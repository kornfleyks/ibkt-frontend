import { CATS } from "../../src/constants/boards/cats.js";
import { ADOPTION_READY_STATUS } from "../../src/constants/catReadiness.js";
import { NOTIFICATIONS_STATUS_OPTIONS } from "../../src/constants/statuses/notificationsStatuses.js";
import { YOUNG_CAT_MONTHS, YOUNG_CAT_DAYS, OLDER_CAT_DAYS, REMINDER_DAYS, FLAG_MIA_DAYS } from "../../src/constants/catCheckIn.js";
import { isDatabaseEnabled } from "../database/db.js";
import { isDatabaseBoard } from "../database/switches.js";
import { listCats, getCat } from "../cats.js";
import { advertSubject } from "../adverts/group.js";
import { listClocks, startClock } from "../catUpdates/clockStore.js";
import { partnerOf } from "../catForm/partner.js";
import { notifySuperAdmins } from "../notifySuperAdmins.js";
import { sendCheckInEmail, sendCheckInReminderEmail } from "../mail/checkInEmails.js";
import { createCheckIn, recordCheckInEmail, latestByCat, listWaiting, claimReminder, claimFlag, replaceCode, listExpiredWithFiles, clearPendingFiles } from "./store.js";
import { removeFromPendingColumn } from "./pendingFiles.js";

// Form C on a schedule (docs/cat-checkins.md). For every listed cat (Adoption Ready) the
// Rescue Partner is emailed a short check-in every 2 weeks for a cat under 7 months
// (worked out from the date of birth) and every month for an older one. This replaces
// the staff reminder every 3 months (catUpdates/check.js, no longer started). A check-in
// nobody answers is reminded after 3 and 6 days, and Mia is told after 9. Each step
// happens once, so a restart or a second server never sends twice.

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_MS = 30.4375 * DAY_MS;
const FIRST_CHECK_DELAY_MS = 4 * 60 * 1000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

const firstNameOf = (name) => String(name ?? "").trim().split(/\s+/)[0] || "there";

// Days between check-ins for a cat: 14 under 7 months, else 30 (also when the date of birth is unknown).
export function intervalDays(cat, now = Date.now()) {
  const born = /^\d{4}-\d{2}-\d{2}/.test(String(cat.dateOfBirth ?? "")) ? new Date(`${cat.dateOfBirth.slice(0, 10)}T00:00:00Z`).getTime() : null;

  return born !== null && (now - born) / MONTH_MS < YOUNG_CAT_MONTHS ? YOUNG_CAT_DAYS : OLDER_CAT_DAYS;
}

// A bonded group of 2 or 3 cats has one check-in (client brief, 2 Dec 2026, item 2.7), kept under the cat with the lowest id (the
// lead), like its advert. The ids of the group of a cat, among the cats that exist: the cat and the cats it is bonded with.
export function groupOf(cat, catOf) {
  return [...new Set([String(cat.id), ...(cat.bondedWithIds ?? []).map(String)])].filter((id) => catOf.has(id)).sort((a, b) => Number(a) - Number(b));
}

// What the schedule should do (no side effects, so the timing is easy to test):
// [{ type: "start" | "send" | "reminder" | "flag", cat, checkIn? }].
// `latest` is { [catId]: newest check-in }, `clocks` the update clocks and `waiting` the
// check-ins nobody answered yet.
export function planCheckIns({ cats, latest, clocks, waiting, now = Date.now() }) {
  const actions = [];
  const clockOf = new Map(clocks.map((clock) => [String(clock.catId), clock]));
  const catOf = new Map(cats.map((cat) => [String(cat.id), cat]));

  for (const cat of cats.filter((entry) => entry.status === ADOPTION_READY_STATUS)) {
    // Only the lead of a bonded group is asked: one check-in answers for the whole group.
    const group = groupOf(cat, catOf);

    if (group[0] !== String(cat.id)) continue;

    const last = latest[String(cat.id)];
    const stillWaiting = last && last.status === "sent" && new Date(last.expiresAt) > now;

    if (stillWaiting) continue;

    const base = last ? last.createdAt : clockOf.get(String(cat.id))?.readySince;

    if (!base) {
      actions.push({ type: "start", cat });
    } else if (now >= new Date(base).getTime() + Math.min(...group.map((id) => intervalDays(catOf.get(id), now))) * DAY_MS) {
      actions.push({ type: "send", cat });
    }
  }

  for (const checkIn of waiting.filter((entry) => entry.source === "scheduled")) {
    const cat = catOf.get(String(checkIn.catId));

    if (!cat || cat.status !== ADOPTION_READY_STATUS) continue;

    const age = (now - new Date(checkIn.createdAt).getTime()) / DAY_MS;

    if (checkIn.remindersSent < REMINDER_DAYS.length && age >= REMINDER_DAYS[checkIn.remindersSent]) {
      actions.push({ type: "reminder", cat, checkIn });
    } else if (checkIn.remindersSent >= REMINDER_DAYS.length && !checkIn.flaggedAt && age >= FLAG_MIA_DAYS) {
      actions.push({ type: "flag", cat, checkIn });
    }
  }

  return actions;
}

// Sends a check-in for a cat to its partner. Resolves to true when one was made.
async function sendFor(cat) {
  const partner = await partnerOf(cat.rescuerId);

  if (!partner) return false;

  // For a bonded group the email speaks about all of them ("Luca and Leo").
  const subject = await advertSubject(cat);
  const made = await createCheckIn({ catId: cat.id, recipientEmail: partner.email, recipientName: partner.firstName, source: "scheduled" });
  const sent = await sendCheckInEmail({ catId: cat.id, cat: subject, email: partner.email, partnerFirstName: partner.firstName, code: made.code, expiresAt: made.expiresAt });

  await recordCheckInEmail(made.id, sent);

  return true;
}

// Runs the schedule. Answers { started, sent, reminders, flagged }.
export async function runCheckInSchedule({ now = Date.now() } = {}) {
  const stats = { started: 0, sent: 0, reminders: 0, flagged: 0, cleaned: 0 };
  const cats = await listCats();
  const [latest, clocks, waiting] = await Promise.all([latestByCat(cats.map((cat) => cat.id)), listClocks(), listWaiting()]);

  for (const action of planCheckIns({ cats, latest, clocks, waiting, now })) {
    try {
      if (action.type === "start") {
        // A cat that was listed before this existed: its clock starts today.
        await startClock(action.cat.id);
        stats.started += 1;
      } else if (action.type === "send") {
        if (await sendFor(action.cat)) stats.sent += 1;
      } else if (action.type === "reminder") {
        if (!(await claimReminder(action.checkIn.id, action.checkIn.remindersSent))) continue;

        const code = await replaceCode(action.checkIn.id);

        await sendCheckInReminderEmail({
          catId: action.cat.id,
          cat: await advertSubject(action.cat),
          email: action.checkIn.recipientEmail,
          partnerFirstName: firstNameOf(action.checkIn.recipientName),
          code,
          expiresAt: action.checkIn.expiresAt,
        });
        stats.reminders += 1;
      } else if (action.type === "flag") {
        if (!(await claimFlag(action.checkIn.id))) continue;

        const cat = await advertSubject((await getCat(action.cat.id)) ?? action.cat);

        await notifySuperAdmins({
          type: NOTIFICATIONS_STATUS_OPTIONS.TYPE.CAT_UPDATE_TO_REVIEW,
          message: `Nobody has answered the check-in for ${cat.name} after ${FLAG_MIA_DAYS} days and two reminders`,
          actor: { id: "system", name: "IBKT System" },
          target: { boardId: CATS.BOARD_ID, itemId: cat.id, name: cat.name },
          link: `/cats/${cat.id}`,
        });
        stats.flagged += 1;
      }
    } catch (err) {
      console.error(`Check-in schedule: ${action.type} for cat ${action.cat?.id} failed.`, err.message);
    }
  }

  // The files of a check-in nobody answered are not kept once its link has expired.
  for (const checkIn of await listExpiredWithFiles()) {
    try {
      await removeFromPendingColumn(checkIn.catId, checkIn.pendingFiles.map((file) => file.assetId));
      await clearPendingFiles(checkIn.id);
      stats.cleaned += 1;
    } catch (err) {
      console.error(`Check-in schedule: couldn't clean the files of check-in ${checkIn.id}.`, err.message);
    }
  }

  return stats;
}

// Every 6 hours, so a step is not a day late.
export function startCheckInSchedule() {
  if (!isDatabaseEnabled() || !isDatabaseBoard("cats")) return;

  const run = () =>
    runCheckInSchedule()
      .then((stats) => (stats.started || stats.sent || stats.reminders || stats.flagged || stats.cleaned) && console.log("Check-in schedule:", JSON.stringify(stats)))
      .catch((err) => console.error("Check-in schedule failed.", err.message));

  setTimeout(run, FIRST_CHECK_DELAY_MS).unref?.();
  setInterval(run, CHECK_INTERVAL_MS).unref?.();
}
