import { query } from "../database/db.js";

// The adoption_contracts table (scripts/databaseSchema.js, docs/contracts.md): one row for each draft or final contract
// that Oriel made for an application, with the text that was agreed (so the signed copy is the text the adopter saw), the
// law and the fee, who made it, when it was sent, and for a final contract whether and when it was signed. App-only.

const iso = (value) => (value ? new Date(value).toISOString() : null);

function toRow(row) {
  return {
    id: String(row.id),
    applicationId: String(row.application_id),
    kind: row.kind,
    law: row.law,
    fee: row.fee,
    catIds: row.cat_ids,
    content: row.content,
    pdfHash: row.pdf_hash,
    assetId: row.asset_id,
    createdById: row.created_by_id,
    createdByName: row.created_by_name,
    createdAt: iso(row.created_at),
    sentTo: row.sent_to,
    sentAt: iso(row.sent_at),
    supersededAt: iso(row.superseded_at),
    signedName: row.signed_name,
    signedAt: iso(row.signed_at),
    signedAssetId: row.signed_asset_id,
    paymentDueFrom: iso(row.payment_due_from),
    paymentNotices: row.payment_notices,
    lastPaymentNoticeAt: iso(row.last_payment_notice_at),
  };
}

// Saves a new draft or final contract and retires the earlier one of the same kind, in one statement each.
export async function insertContract({ applicationId, kind, law, fee, catIds, content, pdfHash, by }) {
  await query("update adoption_contracts set superseded_at = now() where application_id = $1 and kind = $2 and superseded_at is null", [Number(applicationId), kind]);

  const { rows } = await query(
    `insert into adoption_contracts (application_id, kind, law, fee, cat_ids, content, pdf_hash, created_by_id, created_by_name)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning *`,
    [Number(applicationId), kind, law, fee, JSON.stringify(catIds), JSON.stringify(content), pdfHash, by?.id ? String(by.id) : null, by?.name ?? null],
  );

  return toRow(rows[0]);
}

export async function setAsset(id, assetId) {
  await query("update adoption_contracts set asset_id = $2 where id = $1", [Number(id), assetId]);
}

export async function markSent(id, to) {
  await query("update adoption_contracts set sent_to = $2, sent_at = now() where id = $1", [Number(id), to]);
}

// A contract that was made but not sent (the email failed) is retired, so it does not count as a step.
export async function retire(id) {
  await query("update adoption_contracts set superseded_at = now() where id = $1", [Number(id)]);
}

// The contract of a kind that is still current for an application, or null.
export async function currentContract(applicationId, kind) {
  const { rows } = await query("select * from adoption_contracts where application_id = $1 and kind = $2 and superseded_at is null order by id desc limit 1", [Number(applicationId), kind]);

  return rows[0] ? toRow(rows[0]) : null;
}

// The adopter signs: an atomic claim, true for the one call that did it, so a contract is signed once.
export async function claimSigned(id, name) {
  const { rows } = await query("update adoption_contracts set signed_name = $2, signed_at = now() where id = $1 and kind = 'final' and signed_at is null and superseded_at is null returning *", [Number(id), name]);

  return rows[0] ? toRow(rows[0]) : null;
}

// Gives the claim back when the work after it failed, so the adopter can sign again.
export async function releaseSigned(id) {
  await query("update adoption_contracts set signed_name = null, signed_at = null where id = $1", [Number(id)]);
}

export async function setSignedAsset(id, assetId) {
  await query("update adoption_contracts set signed_asset_id = $2 where id = $1", [Number(id), assetId]);
}

// The signed final contracts whose fee may still need following up: signed, current, and not yet notified 3 times.
export async function signedContractsToFollow() {
  const { rows } = await query("select * from adoption_contracts where kind = 'final' and signed_at is not null and superseded_at is null and payment_notices < 3 order by signed_at");

  return rows.map(toRow);
}

// Starts the clock of the fee follow-up the first time the fee is due. Resolves to the row.
export async function startPaymentClock(id) {
  const { rows } = await query("update adoption_contracts set payment_due_from = coalesce(payment_due_from, now()) where id = $1 returning *", [Number(id)]);

  return toRow(rows[0]);
}

// Counts one staff notification. An atomic claim: true for the one call that did it, so a notification is sent once.
export async function claimPaymentNotice(id, expectedNotices) {
  const { rowCount } = await query("update adoption_contracts set payment_notices = payment_notices + 1, last_payment_notice_at = now() where id = $1 and payment_notices = $2", [Number(id), expectedNotices]);

  return rowCount === 1;
}
