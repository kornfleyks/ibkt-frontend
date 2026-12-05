import crypto from "node:crypto";
import { query } from "../database/db.js";
import { CHECKIN_LINK_DAYS } from "../../src/constants/catCheckIn.js";

// The cat_form_checkins table (scripts/databaseSchema.js): the check-ins about listed
// cats (docs/cat-checkins.md). A check-in is sent to the Rescue Partner, who may forward
// the link to the foster, so the code in the address is the only credential. Only a
// hash of each code is stored. The status goes sent, then answered, then accepted or
// dismissed by Mia. Nothing is changed on the cat until she accepts.

const hashCode = (code) => crypto.createHash("sha256").update(String(code)).digest("hex");
const newCode = () => crypto.randomBytes(32).toString("base64url");
const iso = (value) => (value ? new Date(value).toISOString() : null);

function toCheckIn(row) {
  return {
    id: String(row.id),
    catId: String(row.cat_id),
    source: row.source,
    recipientEmail: row.recipient_email,
    recipientName: row.recipient_name,
    createdAt: iso(row.created_at),
    expiresAt: iso(row.expires_at),
    openedAt: iso(row.opened_at),
    remindersSent: row.reminders_sent,
    flaggedAt: iso(row.flagged_at),
    status: row.status,
    answeredAt: iso(row.answered_at),
    answers: row.answers ?? null,
    urgent: row.urgent,
    pendingFiles: row.pending_files ?? [],
    decidedBy: row.decided_by,
    decidedAt: iso(row.decided_at),
  };
}

// Makes a check-in for a cat and resolves to { id, code, expiresAt }.
export async function createCheckIn({ catId, recipientEmail = null, recipientName = null, source = "scheduled" }) {
  const code = newCode();
  const expiresAt = new Date(Date.now() + CHECKIN_LINK_DAYS * 24 * 60 * 60 * 1000);
  const { rows } = await query(
    `insert into cat_form_checkins (cat_id, token_hash, source, recipient_email, recipient_name, expires_at)
     values ($1, $2, $3, $4, $5, $6) returning id`,
    [Number(catId), hashCode(code), source, recipientEmail, recipientName, expiresAt],
  );

  return { id: String(rows[0].id), code, expiresAt };
}

export async function recordCheckInEmail(id, { status, error }) {
  await query("update cat_form_checkins set email_status = $2, email_error = $3 where id = $1", [Number(id), status, error ? String(error).slice(0, 500) : null]);
}

// The check-in a link opens, while the link works (not expired), else null. It still
// opens after it was answered, so the page can say so.
export async function findByCode(code) {
  const { rows } = await query("select * from cat_form_checkins where token_hash = $1 and expires_at > now()", [hashCode(code)]);

  return rows[0] ? toCheckIn(rows[0]) : null;
}

export async function getCheckIn(id) {
  const { rows } = await query("select * from cat_form_checkins where id = $1", [Number(id)]);

  return rows[0] ? toCheckIn(rows[0]) : null;
}

export async function markOpened(id) {
  await query("update cat_form_checkins set opened_at = coalesce(opened_at, now()) where id = $1", [Number(id)]);
}

// Saves the answers, for the single caller that finds the check-in still waiting
// (so an answer cannot be sent twice). Resolves to the check-in, or null.
export async function submitAnswers(id, { answers, urgent }) {
  const { rows } = await query(
    "update cat_form_checkins set status = 'answered', answered_at = now(), answers = $2, urgent = $3 where id = $1 and status = 'sent' and expires_at > now() returning *",
    [Number(id), JSON.stringify(answers), urgent],
  );

  return rows[0] ? toCheckIn(rows[0]) : null;
}

// Adds a file the sender added to a check-in (it waits in the cat's pending files column),
// unless the check-in already has `max` files or was answered. The count is checked in the
// update itself, so parallel uploads cannot pass it together. Resolves to the files, or null.
export async function addPendingFile(id, file, max) {
  const { rows } = await query(
    `update cat_form_checkins set pending_files = pending_files || $2::jsonb
      where id = $1 and status = 'sent' and expires_at > now() and jsonb_array_length(pending_files) < $3 returning pending_files`,
    [Number(id), JSON.stringify([file]), max],
  );

  return rows[0]?.pending_files ?? null;
}

// The answered check-ins that wait for Mia, oldest first, then the ones decided in the last 30 days.
export async function listForReview() {
  const { rows } = await query(
    `select * from cat_form_checkins
      where status = 'answered' or (status in ('accepted', 'dismissed') and decided_at > now() - interval '30 days')
      order by (status = 'answered') desc, coalesce(decided_at, answered_at) desc`,
  );

  return rows.map(toCheckIn);
}

// Mia's decision, for the single caller that finds the check-in still answered.
// Resolves to the check-in, or null.
export async function decide(id, { status, by, notes = null }) {
  const { rows } = await query(
    "update cat_form_checkins set status = $2, decided_by = $3, decided_at = now(), decision_notes = $4 where id = $1 and status = 'answered' returning *",
    [Number(id), status, by, notes],
  );

  return rows[0] ? toCheckIn(rows[0]) : null;
}

// The newest check-in of each cat in `catIds`: { [catId]: check-in }.
export async function latestByCat(catIds) {
  if (!catIds.length) return {};

  const { rows } = await query("select distinct on (cat_id) * from cat_form_checkins where cat_id = any($1::bigint[]) order by cat_id, created_at desc", [catIds.map(Number)]);

  return Object.fromEntries(rows.map((row) => [String(row.cat_id), toCheckIn(row)]));
}

// Check-ins still waiting for an answer, for the reminders: [check-in].
export async function listWaiting() {
  const { rows } = await query("select * from cat_form_checkins where status = 'sent' and expires_at > now() order by created_at");

  return rows.map(toCheckIn);
}

// Check-ins nobody answered whose link has expired and that still hold files, for the
// cleanup: [check-in].
export async function listExpiredWithFiles() {
  const { rows } = await query("select * from cat_form_checkins where status = 'sent' and expires_at <= now() and jsonb_array_length(pending_files) > 0");

  return rows.map(toCheckIn);
}

// The files of a check-in were removed from the cat's pending column.
export async function clearPendingFiles(id) {
  await query("update cat_form_checkins set pending_files = '[]'::jsonb where id = $1", [Number(id)]);
}

// How many check-ins this cat's partner asked for since `sinceMs` ago (a cap against misuse).
export async function countRecentOnDemand(catId, sinceMs) {
  const { rows } = await query("select count(*)::int as n from cat_form_checkins where cat_id = $1 and source = 'partner' and created_at > $2", [
    Number(catId),
    new Date(Date.now() - sinceMs),
  ]);

  return rows[0].n;
}

// Counts one reminder (or sets the count to `to`), for the single caller that finds the
// counter where it expected it. Resolves to true for that caller.
export async function claimReminder(id, expected) {
  const { rowCount } = await query(
    "update cat_form_checkins set reminders_sent = reminders_sent + 1, last_reminder_at = now() where id = $1 and reminders_sent = $2 and status = 'sent'",
    [Number(id), expected],
  );

  return rowCount > 0;
}

export async function claimFlag(id) {
  const { rowCount } = await query("update cat_form_checkins set flagged_at = now() where id = $1 and flagged_at is null and status = 'sent'", [Number(id)]);

  return rowCount > 0;
}

// A reminder needs a link and the first code is not stored: this gives the check-in a
// new code, and the older one stops working, so a check-in has one working link.
// Resolves to the new code.
export async function replaceCode(id) {
  const code = newCode();

  await query("update cat_form_checkins set token_hash = $2 where id = $1", [Number(id), hashCode(code)]);

  return code;
}
