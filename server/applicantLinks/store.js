import crypto from "node:crypto";
import { query, transaction } from "../database/db.js";

// The applicant_links table (scripts/databaseSchema.js): the links Oriel emails to an applicant or a
// referee (docs/application-flow.md). Purposes:
//   form2    the second form, after Call 2
//   video    the home video upload
//   referee  a reference request, one for each referee slot (1 to 3) of an application
//   goinghome  the going-home list for a foster, one for each cat of an application
//   contract  the final contract of an application, read and signed by the adopter
//   flightdate  the proposed flight date for one person (referee_slot 1 adopter, 2 rescuer, 3 foster) of a cat, answered yes or no
//   collection  how the adopter will collect the cat, one for each application
//   dropoff   the foster's tap that the cat was handed over, one for each cat
//
// The code in the address is the only credential, so only a SHA-256 hash of it is stored. A new link of the
// same purpose (and referee slot) for an application revokes the old one, so there is one working link at a time.

export const LINK_DAYS = { form2: 14, video: 14, referee: 21, goinghome: 14, contract: 30, flightdate: 14, collection: 30, dropoff: 14 };

const hashCode = (code) => crypto.createHash("sha256").update(String(code)).digest("hex");
const newCode = () => crypto.randomBytes(32).toString("base64url");
const iso = (value) => (value ? new Date(value).toISOString() : null);

function toLink(row) {
  return {
    id: String(row.id),
    purpose: row.purpose,
    applicationId: String(row.application_id),
    refereeSlot: row.referee_slot,
    catId: row.cat_id === null || row.cat_id === undefined ? null : String(row.cat_id),
    email: row.email,
    recipientName: row.recipient_name,
    createdByName: row.created_by_name,
    createdAt: iso(row.created_at),
    expiresAt: iso(row.expires_at),
    openedAt: iso(row.opened_at),
    usedAt: iso(row.used_at),
    revokedAt: iso(row.revoked_at),
    remindersSent: row.reminders_sent,
    lastReminderAt: iso(row.last_reminder_at),
    escalatedAt: iso(row.escalated_at),
    filesReceived: row.files_received ?? 0,
  };
}

// Makes a link and revokes the earlier working one of the same purpose and slot, in one transaction.
// Resolves to { id, code, expiresAt }.
export async function createLink({ purpose, applicationId, refereeSlot = null, catId = null, email = null, recipientName = null, by = null }) {
  const code = newCode();
  const expiresAt = new Date(Date.now() + (LINK_DAYS[purpose] ?? 14) * 24 * 60 * 60 * 1000);

  return transaction(async (run) => {
    await run(
      `update applicant_links set revoked_at = now()
       where application_id = $1 and purpose = $2 and referee_slot is not distinct from $3 and cat_id is not distinct from $4 and revoked_at is null and used_at is null`,
      [Number(applicationId), purpose, refereeSlot, catId === null ? null : Number(catId)],
    );

    const { rows } = await run(
      `insert into applicant_links (purpose, application_id, referee_slot, cat_id, token_hash, email, recipient_name, created_by_id, created_by_name, expires_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id`,
      [purpose, Number(applicationId), refereeSlot, catId === null ? null : Number(catId), hashCode(code), email, recipientName, by?.id ? String(by.id) : null, by?.name ?? null, expiresAt],
    );

    return { id: String(rows[0].id), code, expiresAt };
  });
}

// The link a code opens for `purpose`, while it works (not expired, not revoked), else null. It still opens after
// it was used, so the page can say so.
export async function findLink(code, purpose) {
  if (typeof code !== "string" || code.length < 20 || code.length > 100) return null;

  const { rows } = await query("select * from applicant_links where token_hash = $1 and purpose = $2 and revoked_at is null and expires_at > now()", [hashCode(code), purpose]);

  return rows[0] ? toLink(rows[0]) : null;
}

export async function markOpened(id) {
  await query("update applicant_links set opened_at = coalesce(opened_at, now()) where id = $1", [Number(id)]);
}

// Marks the link used. Resolves to true for the one call that did it (an atomic claim), so a link answers once.
export async function markUsed(id) {
  const { rowCount } = await query("update applicant_links set used_at = now() where id = $1 and used_at is null", [Number(id)]);

  return rowCount === 1;
}

// Gives a claim back when the work after it failed, so the same link can be used again.
// Claims a place for one more file on a link that is still open, at most `max` in all. Answers the new count, or null
// when the link is closed or full. A claim is given back with releaseFileSlot when the file could not be kept.
export async function claimFileSlot(id, max) {
  const { rows } = await query("update applicant_links set files_received = files_received + 1 where id = $1 and used_at is null and files_received < $2 returning files_received", [Number(id), max]);

  return rows[0]?.files_received ?? null;
}

export async function releaseFileSlot(id) {
  await query("update applicant_links set files_received = greatest(files_received - 1, 0) where id = $1", [Number(id)]);
}

export async function releaseUsed(id) {
  await query("update applicant_links set used_at = null where id = $1", [Number(id)]);
}

// The links of an application, newest first, for the staff view.
export async function linksOf(applicationId) {
  const { rows } = await query("select * from applicant_links where application_id = $1 order by created_at desc", [Number(applicationId)]);

  return rows.map(toLink);
}

// Links still waiting for an answer, for the chasing job: working, not used, created before `olderThan`.
export async function waitingLinks({ purposes, olderThan }) {
  const { rows } = await query(
    `select * from applicant_links
     where purpose = any($1) and used_at is null and revoked_at is null and expires_at > now() and created_at < $2
     order by created_at`,
    [purposes, olderThan],
  );

  return rows.map(toLink);
}

export async function recordReminder(id) {
  await query("update applicant_links set reminders_sent = reminders_sent + 1, last_reminder_at = now() where id = $1", [Number(id)]);
}

export async function markEscalated(id) {
  await query("update applicant_links set escalated_at = now() where id = $1", [Number(id)]);
}

// Replaces the code of a link (a reminder sends a fresh link, the old one stops working) and extends the
// expiry. Resolves to { code, expiresAt }.
export async function replaceCode(id, purpose) {
  const code = newCode();
  const expiresAt = new Date(Date.now() + (LINK_DAYS[purpose] ?? 14) * 24 * 60 * 60 * 1000);

  await query("update applicant_links set token_hash = $2, expires_at = $3 where id = $1", [Number(id), hashCode(code), expiresAt]);

  return { code, expiresAt };
}
