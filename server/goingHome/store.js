import { query } from "../database/db.js";
import { LIST_STATUS, LIST_QUESTIONS, LIST_ANSWER_MAX } from "../../src/constants/goingHome.js";

// The going_home table (scripts/databaseSchema.js, docs/going-home.md): one row for each cat of an approved adoption, with
// the going-home list (Form D), the crate training and the checklist reminders. App-only: never sent to Monday.

const iso = (value) => (value ? new Date(value).toISOString() : null);

function toRow(row) {
  return {
    catId: String(row.cat_id),
    applicationId: String(row.application_id),
    listStatus: row.list_status,
    answers: row.list_answers ?? {},
    fosterName: row.foster_name,
    fosterEmail: row.foster_email,
    fosterSentAt: iso(row.foster_sent_at),
    fosterDoneAt: iso(row.foster_done_at),
    rescuerConfirmedAt: iso(row.rescuer_confirmed_at),
    sentAt: iso(row.sent_at),
    crateStartedAt: iso(row.crate_started_at),
    crateNote: row.crate_note,
    firstNoticeAt: iso(row.first_notice_at),
    remindersSent: row.reminders_sent,
    lastReminderAt: iso(row.last_reminder_at),
    manualRemindersSent: row.manual_reminders_sent ?? 0,
    lastManualReminderAt: iso(row.last_manual_reminder_at),
    flaggedAt: iso(row.flagged_at),
  };
}

// The row of a cat, made when it is first needed. `applicationId` follows the cat if it was matched again.
export async function ensureRow(catId, applicationId) {
  const { rows } = await query(
    `insert into going_home (cat_id, application_id) values ($1, $2)
     on conflict (cat_id) do update set application_id = excluded.application_id, updated_at = now()
     returning *`,
    [Number(catId), Number(applicationId)],
  );

  return toRow(rows[0]);
}

export async function getRow(catId) {
  const { rows } = await query("select * from going_home where cat_id = $1", [Number(catId)]);

  return rows[0] ? toRow(rows[0]) : null;
}

// The answers as kept: only the questions of the list, text, trimmed and bounded. Anything else is dropped.
export function cleanListAnswers(input) {
  const answers = {};

  for (const question of LIST_QUESTIONS) {
    const value = input?.[question.key];

    if (typeof value === "string" && value.trim()) answers[question.key] = value.trim().slice(0, LIST_ANSWER_MAX);
  }

  return answers;
}

export async function saveAnswers(catId, answers) {
  await query("update going_home set list_answers = $2, updated_at = now() where cat_id = $1", [Number(catId), JSON.stringify(answers)]);
}

// The list goes to the foster (or is started by the rescuer). Only from before the foster has finished.
export async function markWithFoster(catId, { name, email }) {
  await query(
    `update going_home set list_status = $2, foster_name = $3, foster_email = $4, foster_sent_at = now(), updated_at = now()
     where cat_id = $1 and list_status in ('not_started', 'with_foster', 'foster_done')`,
    [Number(catId), LIST_STATUS.WITH_FOSTER, name, email],
  );
}

// The foster sent the list: answers saved and the status moves on. false when it is already past the foster.
export async function markFosterDone(catId, answers) {
  const { rowCount } = await query(
    `update going_home set list_answers = $2, list_status = $3, foster_done_at = now(), updated_at = now()
     where cat_id = $1 and list_status in ('with_foster', 'foster_done')`,
    [Number(catId), JSON.stringify(answers), LIST_STATUS.FOSTER_DONE],
  );

  return rowCount === 1;
}

export async function confirmByRescuer(catId, by) {
  const { rowCount } = await query(
    `update going_home set list_status = $2, rescuer_confirmed_at = now(), rescuer_confirmed_by = $3, updated_at = now()
     where cat_id = $1 and list_status in ('not_started', 'with_foster', 'foster_done', 'rescuer_confirmed')`,
    [Number(catId), LIST_STATUS.RESCUER_CONFIRMED, by],
  );

  return rowCount === 1;
}

// IBKT sent it to the adopter. A claim: true for the one call that did it, so it is sent once.
export async function markSent(catId, by) {
  const { rowCount } = await query(
    `update going_home set list_status = $2, sent_at = now(), sent_by = $3, updated_at = now()
     where cat_id = $1 and list_status = 'rescuer_confirmed'`,
    [Number(catId), LIST_STATUS.SENT, by],
  );

  return rowCount === 1;
}

// Gives the claim back when the email failed, so it can be sent again.
export async function releaseSent(catId) {
  await query("update going_home set list_status = $2, sent_at = null, sent_by = null, updated_at = now() where cat_id = $1 and list_status = 'sent'", [Number(catId), LIST_STATUS.RESCUER_CONFIRMED]);
}

export async function startCrate(catId, note) {
  await query("update going_home set crate_started_at = coalesce(crate_started_at, now()), crate_note = coalesce($2, crate_note), updated_at = now() where cat_id = $1", [Number(catId), note]);
}

export async function recordFirstNotice(catId) {
  const { rowCount } = await query("update going_home set first_notice_at = now() where cat_id = $1 and first_notice_at is null", [Number(catId)]);

  return rowCount === 1;
}

export async function recordReminder(catId) {
  await query("update going_home set reminders_sent = reminders_sent + 1, last_reminder_at = now() where cat_id = $1", [Number(catId)]);
}

// Gives the claim of the first email back when it could not be sent, so it is sent later.
export async function releaseFirstNotice(catId) {
  await query("update going_home set first_notice_at = null where cat_id = $1", [Number(catId)]);
}

// A reminder sent by staff with the button. Counted apart from the timed reminders (see the schema).
export async function recordManualReminder(catId) {
  await query("update going_home set manual_reminders_sent = manual_reminders_sent + 1, last_manual_reminder_at = now() where cat_id = $1", [Number(catId)]);
}

export async function recordFlag(catId) {
  const { rowCount } = await query("update going_home set flagged_at = now() where cat_id = $1 and flagged_at is null", [Number(catId)]);

  return rowCount === 1;
}
