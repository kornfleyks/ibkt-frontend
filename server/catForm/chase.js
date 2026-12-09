import { CATS } from "../../src/constants/boards/cats.js";
import { CATS_STATUS_OPTIONS } from "../../src/constants/statuses/catsStatuses.js";
import { NOTIFICATIONS_STATUS_OPTIONS } from "../../src/constants/statuses/notificationsStatuses.js";
import { readinessProblems } from "../../src/constants/catReadiness.js";
import { query, isDatabaseEnabled } from "../database/db.js";
import { isDatabaseBoard } from "../database/switches.js";
import { listCats, getCat } from "../cats.js";
import { notifySuperAdmins } from "../notifySuperAdmins.js";
import { sendFosterReminderEmail } from "../mail/catFormEmails.js";
import { INVITATION_TTL_MS, listForChase, recordReminder, replaceCode } from "./invitations.js";

// The automatic chasing of what a cat's form still needs (docs/cat-form.md):
//
//   A foster who was sent the form and has not saved anything is reminded after 1
//     day and after 2 days (the link works for 3).
//   For every cat that is still Intake, Mia is told after 9 days that it is still
//     missing something.
//
// The reminders to the Rescue Partner (what is missing after 3 and 6 days, and the foster
// link that ran out) are no longer sent one by one: they are tasks in the daily list of
// partnerDigest/ (client brief, 8 Dec 2026). The bell for Mia at 9 days is the "overdue"
// of that list.
//
// Each step happens once (the counters are changed with a conditional update),
// so a restart, or two servers running the check, never send twice.

const STATUS = CATS_STATUS_OPTIONS.STATUS;
const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_CHECK_DELAY_MS = 3 * 60 * 1000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const FOSTER_REMINDER_DAYS = [1, 2];
const FLAG_MIA_DAYS = 9;
// A cat is chased for this long and no longer, so an abandoned draft is not chased for ever.
const GIVE_UP_DAYS = 60;

const ageDays = (iso, now) => (now - new Date(iso).getTime()) / DAY_MS;
const firstNameOf = (name) => String(name ?? "").trim().split(/\s+/)[0] || "there";

// What the check should do, from the cats, their chase rows and the invitations
// (no side effects, so the timing is easy to test):
// [{ type: "fosterReminder" | "flagMia", ... }].
export function planChase({ cats, chases, invitations, now = Date.now() }) {
  const actions = [];
  const chaseOf = new Map(chases.map((chase) => [String(chase.catId), chase]));
  const catOf = new Map(cats.map((cat) => [String(cat.id), cat]));

  for (const invitation of invitations) {
    const cat = catOf.get(String(invitation.catId));

    if (!cat || cat.status !== STATUS.INTAKE || invitation.savedAt) continue;

    const age = ageDays(invitation.createdAt, now);

    if (new Date(invitation.expiresAt) > now) {
      // Link still works: the reminder the foster is due, if any.
      if (invitation.remindersSent < FOSTER_REMINDER_DAYS.length && age >= FOSTER_REMINDER_DAYS[invitation.remindersSent]) {
        actions.push({ type: "fosterReminder", cat, invitation });
      }
    }
  }

  for (const cat of cats) {
    if (cat.status !== STATUS.INTAKE || !cat.createdAt || !cat.rescuerId) continue;

    const age = ageDays(cat.createdAt, now);

    if (age < FLAG_MIA_DAYS || age > GIVE_UP_DAYS) continue;

    const chase = chaseOf.get(String(cat.id)) ?? { reminders: 0, flaggedAt: null };

    if (!chase.flaggedAt) actions.push({ type: "flagMia", cat, chase });
  }

  return actions;
}

async function loadChases() {
  const { rows } = await query("select cat_id, reminders, last_reminder_at, flagged_at from cat_form_chases");

  return rows.map((row) => ({ catId: String(row.cat_id), reminders: row.reminders, lastReminderAt: row.last_reminder_at, flaggedAt: row.flagged_at }));
}

async function claimFlag(catId) {
  const { rowCount } = await query("update cat_form_chases set flagged_at = now() where cat_id = $1 and flagged_at is null", [Number(catId)]);

  return rowCount > 0;
}

const missingLabels = (cat) => readinessProblems(cat).map((problem) => (problem.detail ? `${problem.label} (${problem.detail})` : problem.label));

// Runs the check. Answers { fosterReminders, flagged }.
export async function runCatFormChase({ now = Date.now() } = {}) {
  const stats = { fosterReminders: 0, flagged: 0 };
  const [cats, chases, invitations] = await Promise.all([listCats(), loadChases(), listForChase()]);

  for (const action of planChase({ cats, chases, invitations, now })) {
    try {
      if (action.type === "fosterReminder") {
        if (!(await recordReminder(action.invitation.id, action.invitation.remindersSent))) continue;

        // The link's code is not stored, so a reminder carries a fresh code for the same invitation.
        const code = await replaceCode(action.invitation.id);
        const partner = action.invitation.invitedByName;

        await sendFosterReminderEmail({
          catId: action.cat.id,
          cat: action.cat,
          email: action.invitation.fosterEmail,
          fosterFirstName: action.invitation.fosterFirstName,
          partnerFirstName: firstNameOf(partner),
          code,
          expiresAt: action.invitation.expiresAt,
        });
        stats.fosterReminders += 1;
      } else if (action.type === "flagMia") {
        if (!(await claimFlag(action.cat.id))) continue;

        const fresh = (await getCat(action.cat.id)) ?? action.cat;
        const missing = missingLabels(fresh);

        if (missing.length === 0) continue;

        await notifySuperAdmins({
          type: NOTIFICATIONS_STATUS_OPTIONS.TYPE.CAT_FROM_PARTNER,
          message: `${fresh.name} has been waiting ${FLAG_MIA_DAYS} days and is still missing ${missing.length} item(s)`,
          actor: { id: "system", name: "IBKT System" },
          target: { boardId: CATS.BOARD_ID, itemId: fresh.id, name: fresh.name },
          link: `/cats/${fresh.id}`,
        });
        stats.flagged += 1;
      }
    } catch (err) {
      console.error(`Cat form chase: ${action.type} for cat ${action.cat?.id} failed.`, err.message);
    }
  }

  return stats;
}

// Daily would do for days-long steps; every 6 hours keeps a step from being a day late.
export function startCatFormChase() {
  if (!isDatabaseEnabled() || !isDatabaseBoard("cats")) return;

  const run = () =>
    runCatFormChase()
      .then((stats) => (stats.fosterReminders || stats.flagged) && console.log("Cat form chase:", JSON.stringify(stats)))
      .catch((err) => console.error("Cat form chase failed.", err.message));

  setTimeout(run, FIRST_CHECK_DELAY_MS).unref?.();
  setInterval(run, CHECK_INTERVAL_MS).unref?.();
}

export { INVITATION_TTL_MS };
