import crypto from "node:crypto";
import { query, transaction } from "../database/db.js";

// The cat_form_invitations table (scripts/databaseSchema.js): the links a Rescue
// Partner sends to a foster so that the foster can fill in the cat form of one
// of the partner's cats (docs/cat-form.md). One shared draft for each cat: the
// link opens that cat's form and nothing else. Only a hash of each link's code is
// stored, so a copy of the database cannot be used to open a form.

export const INVITATION_TTL_MS = 3 * 24 * 60 * 60 * 1000;

const hashCode = (code) => crypto.createHash("sha256").update(String(code)).digest("hex");
const newCode = () => crypto.randomBytes(32).toString("base64url");

function toInvitation(row) {
  return {
    id: String(row.id),
    catId: String(row.cat_id),
    invitedByUserId: row.invited_by_user_id,
    invitedByName: row.invited_by_name,
    invitedByEmail: row.invited_by_email,
    fosterFirstName: row.foster_first_name ?? "",
    fosterLastName: row.foster_last_name ?? "",
    fosterEmail: row.foster_email,
    fosterPhone: row.foster_phone ?? "",
    fosterId: row.foster_id ? String(row.foster_id) : null,
    expiresAt: row.expires_at,
    emailStatus: row.email_status,
    openedAt: row.opened_at,
    savedAt: row.saved_at,
    partnerNotifiedAt: row.partner_notified_at,
    remindersSent: row.reminders_sent,
    lastReminderAt: row.last_reminder_at,
    createdAt: row.created_at,
  };
}

// Thrown by createInvitation when the person has made too many links in the last hour.
export class InvitationLimitError extends Error {}

// Makes a link for a cat and resolves to { id, code, expiresAt }. Earlier links of
// the same cat stop working, so a cat has one link at a time. The cap on links per
// hour (`maxPerHour`), the revoking of the earlier link and the new link are one
// transaction, locked for the person, so two requests cannot both pass the cap and a
// failure never leaves the cat without a working link.
export async function createInvitation({ catId, invitedBy, foster, maxPerHour }) {
  const code = newCode();
  const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);

  const id = await transaction(async (run) => {
    await run("select pg_advisory_xact_lock(hashtext($1))", [`cat_form_invitation:${invitedBy.id}`]);

    const { rows: counted } = await run("select count(*)::int as n from cat_form_invitations where invited_by_user_id = $1 and created_at > $2", [
      String(invitedBy.id),
      new Date(Date.now() - 60 * 60 * 1000),
    ]);

    if (counted[0].n >= maxPerHour) throw new InvitationLimitError();

    await run("update cat_form_invitations set revoked_at = now() where cat_id = $1 and revoked_at is null", [Number(catId)]);

    const { rows } = await run(
      `insert into cat_form_invitations
         (cat_id, token_hash, invited_by_user_id, invited_by_name, invited_by_email, foster_first_name, foster_last_name, foster_email, expires_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id`,
      [Number(catId), hashCode(code), String(invitedBy.id), invitedBy.name, invitedBy.email, foster.firstName, foster.lastName, foster.email, expiresAt],
    );

    return String(rows[0].id);
  });

  return { id, code, expiresAt };
}

// What the last email about this invitation did: "sent", "skipped" or "failed".
export async function recordInvitationEmail(id, { status, error }) {
  await query("update cat_form_invitations set email_status = $2, email_error = $3, email_at = now() where id = $1", [
    Number(id),
    status,
    error ? String(error).slice(0, 500) : null,
  ]);
}

// The invitation a link opens, while the link works (not revoked, not expired), else null.
export async function findOpenInvitation(code) {
  const { rows } = await query("select * from cat_form_invitations where token_hash = $1 and revoked_at is null and expires_at > now()", [hashCode(code)]);

  return rows[0] ? toInvitation(rows[0]) : null;
}

// The first time the foster opens the form.
export async function markOpened(id) {
  await query("update cat_form_invitations set opened_at = coalesce(opened_at, now()) where id = $1", [Number(id)]);
}

// The foster saved: keeps their name and phone (the form lets them correct them) and
// when. The email stays the one the partner invited: it is what a foster record may be
// linked to. `foster` is { firstName, lastName, phone, fosterId }.
export async function markSaved(id, foster) {
  await query(
    `update cat_form_invitations
        set saved_at = now(), foster_first_name = $2, foster_last_name = $3, foster_phone = $4,
            foster_id = coalesce($5, foster_id)
      where id = $1`,
    [Number(id), foster.firstName, foster.lastName, foster.phone ?? "", foster.fosterId ? Number(foster.fosterId) : null],
  );
}

// Takes the right to email the partner about a save, for the single caller that
// finds the last email older than `minGapMs` (so a foster who saves every minute
// does not send the partner an email each time). Resolves to true for that caller.
export async function claimPartnerNotice(id, minGapMs) {
  const { rowCount } = await query(
    `update cat_form_invitations set partner_notified_at = now()
      where id = $1 and (partner_notified_at is null or partner_notified_at < $2)`,
    [Number(id), new Date(Date.now() - minGapMs)],
  );

  return rowCount > 0;
}

// The newest link of each cat in `catIds`, as { [catId]: invitation }, for the
// partner's list of cats. A revoked link still shows (it was the last one sent).
export async function latestByCat(catIds) {
  if (!catIds.length) return {};

  const { rows } = await query(
    `select distinct on (cat_id) * from cat_form_invitations where cat_id = any($1::bigint[]) order by cat_id, created_at desc`,
    [catIds.map(Number)],
  );

  return Object.fromEntries(rows.map((row) => [String(row.cat_id), toInvitation(row)]));
}

// Invitations the chasing job looks at (catForm/chase.js): not revoked, nothing saved yet, and
// sent within the last 30 days: [invitation].
export async function listForChase() {
  const { rows } = await query(
    "select * from cat_form_invitations where revoked_at is null and saved_at is null and created_at > now() - interval '30 days' order by created_at",
  );

  return rows.map(toInvitation);
}

// Counts one reminder, for the single caller that finds the counter where it
// expected it (`expected`), so a restart or a second server never sends twice. `to`
// sets the counter to a value instead of adding one. Resolves to true for that caller.
export async function recordReminder(id, expected, { to } = {}) {
  const { rowCount } = await query(
    `update cat_form_invitations
        set reminders_sent = ${to === undefined ? "reminders_sent + 1" : "$3"}, last_reminder_at = now()
      where id = $1 and reminders_sent = $2`,
    to === undefined ? [Number(id), expected] : [Number(id), expected, to],
  );

  return rowCount > 0;
}

// A reminder needs a link, and the code of the first email is not stored. This gives
// the invitation a new code, and the older one stops working, so an invitation has one
// working link. Resolves to the new code.
export async function replaceCode(id) {
  const code = newCode();

  await query("update cat_form_invitations set token_hash = $2 where id = $1", [Number(id), hashCode(code)]);

  return code;
}

// What the partner is shown about the last invitation of a cat: "sent", "opened"
// or "saved", who it went to and when.
export function invitationSummary(invitation) {
  if (!invitation) return null;

  return {
    state: invitation.savedAt ? "saved" : invitation.openedAt ? "opened" : "sent",
    fosterName: `${invitation.fosterFirstName} ${invitation.fosterLastName}`.trim(),
    fosterEmail: invitation.fosterEmail,
    sentAt: invitation.createdAt,
    savedAt: invitation.savedAt,
    expired: new Date(invitation.expiresAt) < new Date(),
  };
}
