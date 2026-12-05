import { CATS } from "../../src/constants/boards/cats.js";
import { CATS_STATUS_OPTIONS } from "../../src/constants/statuses/catsStatuses.js";
import { NOTIFICATIONS_STATUS_OPTIONS } from "../../src/constants/statuses/notificationsStatuses.js";
import { readinessProblems } from "../../src/constants/catReadiness.js";
import { query, isDatabaseEnabled } from "../database/db.js";
import { isDatabaseBoard } from "../database/switches.js";
import { listCats, getCat } from "../cats.js";
import { notifySuperAdmins } from "../notifySuperAdmins.js";
import { partnerOf } from "./partner.js";
import { sendFosterReminderEmail, sendPartnerChaseEmail, catWords } from "../mail/catFormEmails.js";
import { emailName } from "../mail/emailText.js";
import { INVITATION_TTL_MS, listForChase, recordReminder, replaceCode } from "./invitations.js";

// The automatic chasing of what a cat's form still needs (docs/cat-form.md). The
// forms document says missing answers are chased from the Rescue Partner and the
// foster until the cat can be listed. The timing is not in the document, so this
// follows the pattern of the check-ins (brief 2.4: reminders after 3 and 6 days, then
// it is flagged to Mia):
//
//   A foster who was sent the form and has not saved anything is reminded after 1
//     day and after 2 days (the link works for 3). When the link ran out unused, the
//     partner is told, once.
//   For every cat that is still Intake, the partner is emailed what is missing 3
//     and 6 days after the cat was added, and Mia is told after 9 days.
//
// Each step happens once (the counters are changed with a conditional update),
// so a restart, or two servers running the check, never send twice.

const STATUS = CATS_STATUS_OPTIONS.STATUS;
const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_CHECK_DELAY_MS = 3 * 60 * 1000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const FOSTER_REMINDER_DAYS = [1, 2];
const PARTNER_REMINDER_DAYS = [3, 6];
const FLAG_MIA_DAYS = 9;
// A cat is chased for this long and no longer, so an abandoned draft is not chased for ever.
const GIVE_UP_DAYS = 60;
const PARTNER_TOLD_OF_EXPIRY = 3;

const ageDays = (iso, now) => (now - new Date(iso).getTime()) / DAY_MS;
const firstNameOf = (name) => String(name ?? "").trim().split(/\s+/)[0] || "there";

// What the check should do, from the cats, their chase rows and the invitations
// (no side effects, so the timing is easy to test):
// [{ type: "fosterReminder" | "partnerExpired" | "partnerReminder" | "flagMia", ... }].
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
    } else if (invitation.remindersSent < PARTNER_TOLD_OF_EXPIRY) {
      actions.push({ type: "partnerExpired", cat, invitation });
    }
  }

  for (const cat of cats) {
    if (cat.status !== STATUS.INTAKE || !cat.createdAt || !cat.rescuerId) continue;

    const age = ageDays(cat.createdAt, now);

    if (age < PARTNER_REMINDER_DAYS[0] || age > GIVE_UP_DAYS) continue;

    const chase = chaseOf.get(String(cat.id)) ?? { reminders: 0, flaggedAt: null };

    if (chase.reminders < PARTNER_REMINDER_DAYS.length && age >= PARTNER_REMINDER_DAYS[chase.reminders]) {
      actions.push({ type: "partnerReminder", cat, chase });
    } else if (chase.reminders >= PARTNER_REMINDER_DAYS.length && !chase.flaggedAt && age >= FLAG_MIA_DAYS) {
      actions.push({ type: "flagMia", cat, chase });
    }
  }

  return actions;
}

async function loadChases() {
  const { rows } = await query("select cat_id, reminders, last_reminder_at, flagged_at from cat_form_chases");

  return rows.map((row) => ({ catId: String(row.cat_id), reminders: row.reminders, lastReminderAt: row.last_reminder_at, flaggedAt: row.flagged_at }));
}

// Takes the next partner reminder for a cat, for the single caller that finds the
// counter where it expected it. Resolves to true for that caller.
async function claimPartnerReminder(catId, expected) {
  await query("insert into cat_form_chases (cat_id) values ($1) on conflict do nothing", [Number(catId)]);

  const { rowCount } = await query("update cat_form_chases set reminders = reminders + 1, last_reminder_at = now() where cat_id = $1 and reminders = $2", [Number(catId), expected]);

  return rowCount > 0;
}

async function claimFlag(catId) {
  const { rowCount } = await query("update cat_form_chases set flagged_at = now() where cat_id = $1 and flagged_at is null", [Number(catId)]);

  return rowCount > 0;
}

const missingLabels = (cat) => readinessProblems(cat).map((problem) => (problem.detail ? `${problem.label} (${problem.detail})` : problem.label));

// Runs the check. Answers { fosterReminders, partnerReminders, expired, flagged }.
export async function runCatFormChase({ now = Date.now() } = {}) {
  const stats = { fosterReminders: 0, partnerReminders: 0, expired: 0, flagged: 0 };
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
      } else if (action.type === "partnerExpired") {
        if (!(await recordReminder(action.invitation.id, action.invitation.remindersSent, { to: PARTNER_TOLD_OF_EXPIRY }))) continue;

        await sendPartnerChaseEmail({
          catId: action.cat.id,
          cat: action.cat,
          email: action.invitation.invitedByEmail,
          partnerFirstName: firstNameOf(action.invitation.invitedByName),
          lines: [`The link we sent to ${emailName(action.invitation.fosterFirstName)} ${emailName(action.invitation.fosterLastName)} for ${catWords(action.cat).name}'s profile ran out before it was used.`, "You can ask the foster again from the cat's page, and we'll send a new link."],
          subject: `${emailName(action.invitation.fosterFirstName)}'s link for ${catWords(action.cat).name} has run out`,
          buttonLabel: `Open ${catWords(action.cat).name}'s form`,
        });
        stats.expired += 1;
      } else if (action.type === "partnerReminder") {
        if (!(await claimPartnerReminder(action.cat.id, action.chase.reminders))) continue;

        const fresh = (await getCat(action.cat.id)) ?? action.cat;
        const missing = missingLabels(fresh);

        // Nothing missing: the cat is complete, so there is nothing to chase.
        if (missing.length === 0) continue;

        const partner = await partnerOf(fresh.rescuerId);

        if (!partner) continue;

        await sendPartnerChaseEmail({
          catId: fresh.id,
          cat: fresh,
          email: partner.email,
          partnerFirstName: partner.firstName,
          lines: [`${catWords(fresh).name} still needs a few things before it can be listed:`, ...missing.slice(0, 15).map((item) => `- ${item}`)],
          subject: `${catWords(fresh).name} still needs a few things`,
          buttonLabel: `Continue ${catWords(fresh).name}'s form`,
        });
        stats.partnerReminders += 1;
      } else if (action.type === "flagMia") {
        if (!(await claimFlag(action.cat.id))) continue;

        const fresh = (await getCat(action.cat.id)) ?? action.cat;
        const missing = missingLabels(fresh);

        if (missing.length === 0) continue;

        await notifySuperAdmins({
          type: NOTIFICATIONS_STATUS_OPTIONS.TYPE.CAT_FROM_PARTNER,
          message: `${fresh.name} has been waiting ${FLAG_MIA_DAYS} days and is still missing ${missing.length} item(s) after two reminders`,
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
      .then((stats) => (stats.fosterReminders || stats.partnerReminders || stats.expired || stats.flagged) && console.log("Cat form chase:", JSON.stringify(stats)))
      .catch((err) => console.error("Cat form chase failed.", err.message));

  setTimeout(run, FIRST_CHECK_DELAY_MS).unref?.();
  setInterval(run, CHECK_INTERVAL_MS).unref?.();
}

export { INVITATION_TTL_MS };
