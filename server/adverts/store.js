import { query } from "../database/db.js";

// The versions of a cat's advert (the cat_advert_drafts table, scripts/databaseSchema.js).
// Every version is one row, so nothing is lost: a draft written by Claude, a change Mia asked
// Queenie for, an edit by hand, a version restored from the history, a failure with its error,
// and the approval. The newest row of a cat is the working copy. The newest 'approved' row is
// the live advert: approving makes a version the live one, and nothing is locked, so a newer
// draft can follow an approved row while the approved one stays live (client, 2 Dec 2026).

function toVersion(row) {
  return {
    id: String(row.id),
    catId: String(row.cat_id),
    status: row.status,
    tagline: row.tagline,
    frontWindow: row.front_window,
    body: row.body,
    internalNotes: row.internal_notes,
    checks: row.checks ?? null,
    instruction: row.instruction,
    detailsHash: row.details_hash,
    reviewRequestedAt: row.review_requested_at ? new Date(row.review_requested_at).toISOString() : null,
    reviewReason: row.review_reason ?? null,
    error: row.error,
    model: row.model,
    reason: row.reason,
    createdBy: row.created_by_name ? { id: row.created_by_id, name: row.created_by_name } : null,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

// Saves a version or a failure and resolves to it.
export async function saveVersion({ catId, status, tagline = null, frontWindow = null, body = null, internalNotes = null, checks = null, instruction = null, detailsHash = null, error = null, model = null, reason, by = null }) {
  const { rows } = await query(
    `insert into cat_advert_drafts
       (cat_id, status, tagline, front_window, body, internal_notes, checks, instruction, details_hash, error, model, reason, created_by_id, created_by_name)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) returning *`,
    [Number(catId), status, tagline, frontWindow, body, internalNotes, checks ? JSON.stringify(checks) : null, instruction, detailsHash, error, model, reason, by?.id ?? null, by?.name ?? null],
  );

  return toVersion(rows[0]);
}

// Keeps the result of the checks on a version.
export async function setChecks(id, checks) {
  const { rows } = await query("update cat_advert_drafts set checks = $2 where id = $1 returning *", [Number(id), JSON.stringify(checks)]);

  return rows[0] ? toVersion(rows[0]) : null;
}

// Approves the draft `draftId`: a new row, status 'approved', with the same text, which becomes
// the live advert. It only works while that draft is still the newest row of the cat, so Mia
// approves exactly what she was looking at and not a newer text that arrived meanwhile.
// `detailsHash` is the hash of the cat's details now. Resolves to the approved version, or null.
export async function approveVersion({ catId, draftId, by, detailsHash }) {
  const { rows } = await query(
    `with latest as (
       select * from cat_advert_drafts where cat_id = $1 order by created_at desc, id desc limit 1
     )
     insert into cat_advert_drafts
       (cat_id, status, tagline, front_window, body, internal_notes, checks, instruction, details_hash, model, reason, created_by_id, created_by_name)
     select cat_id, 'approved', tagline, front_window, body, internal_notes, checks, null, $4, model, 'approve', $3, $5
       from latest where status = 'draft' and id = $2
     returning *`,
    [Number(catId), Number(draftId), by?.id ?? null, detailsHash, by?.name ?? null],
  );

  return rows[0] ? toVersion(rows[0]) : null;
}

// The newest row of a cat (the working copy), or null.
export async function latestVersion(catId) {
  const { rows } = await query("select * from cat_advert_drafts where cat_id = $1 order by created_at desc, id desc limit 1", [Number(catId)]);

  return rows[0] ? toVersion(rows[0]) : null;
}

// Marks the live advert as "needs review" because of news that was accepted (an update that changes what the advert
// mentions). Resolves to true when there is a live advert to mark.
export async function requestReview(catId, reason) {
  const { rowCount } = await query(
    `update cat_advert_drafts set review_requested_at = now(), review_reason = $2
      where id = (select id from cat_advert_drafts where cat_id = $1 and status = 'approved' order by created_at desc, id desc limit 1)`,
    [Number(catId), String(reason ?? "").slice(0, 500) || null],
  );

  return rowCount > 0;
}

// The live advert: the newest approved row, or null.
export async function liveVersion(catId) {
  const { rows } = await query("select * from cat_advert_drafts where cat_id = $1 and status = 'approved' order by created_at desc, id desc limit 1", [Number(catId)]);

  return rows[0] ? toVersion(rows[0]) : null;
}

// One version by id, if it belongs to the cat.
export async function getVersion(catId, id) {
  const { rows } = await query("select * from cat_advert_drafts where cat_id = $1 and id = $2", [Number(catId), Number(id)]);

  return rows[0] ? toVersion(rows[0]) : null;
}

// The history, newest first (the text only for the newest ones, to keep the answer small).
export async function listVersions(catId, limit = 40) {
  const { rows } = await query("select * from cat_advert_drafts where cat_id = $1 order by created_at desc, id desc limit $2", [Number(catId), limit]);

  return rows.map(toVersion);
}

// Whether the cat has any row at all (a draft is written once, when the cat first passes the listing check).
export async function hasAnyVersion(catId) {
  const { rows } = await query("select 1 from cat_advert_drafts where cat_id = $1 limit 1", [Number(catId)]);

  return rows.length > 0;
}

// How many generations were made today (UTC), for the daily cap. Manual edits, restores and
// approvals are not generations, so they are not counted.
export async function generationsToday() {
  const { rows } = await query(
    "select count(*)::int as count from cat_advert_drafts where reason not in ('edit', 'approve', 'restore') and created_at >= (now() at time zone 'utc')::date",
  );

  return rows[0].count;
}
