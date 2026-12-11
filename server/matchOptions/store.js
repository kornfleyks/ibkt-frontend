import { query } from "../database/db.js";

// The application_match_options table (scripts/databaseSchema.js): the cats put forward for an application. An option is
// open until it is chosen or released.

const iso = (value) => (value ? new Date(value).toISOString() : null);

function toOption(row) {
  return {
    id: String(row.id),
    applicationId: String(row.application_id),
    catIds: row.cat_ids.map(String),
    addedByName: row.added_by_name,
    addedAt: iso(row.added_at),
  };
}

// The open options of an application, oldest first.
export async function openOptions(applicationId) {
  const { rows } = await query("select * from application_match_options where application_id = $1 and released_at is null and chosen_at is null order by added_at, id", [Number(applicationId)]);

  return rows.map(toOption);
}

// The open options of every application, for the Matching page: { applicationId: [option] }.
export async function openOptionsByApplication() {
  const { rows } = await query("select * from application_match_options where released_at is null and chosen_at is null order by added_at, id");
  const byApplication = {};

  for (const row of rows.map(toOption)) (byApplication[row.applicationId] ??= []).push(row);

  return byApplication;
}

export async function addOption({ applicationId, catIds, by }) {
  const { rows } = await query("insert into application_match_options (application_id, cat_ids, added_by_id, added_by_name) values ($1, $2, $3, $4) returning *", [
    Number(applicationId),
    catIds.map(Number),
    by?.id ? String(by.id) : null,
    by?.name ?? null,
  ]);

  return toOption(rows[0]);
}

// Releases one open option. Answers false when it is not an open option of the application.
export async function releaseOption(applicationId, optionId, by) {
  const { rowCount } = await query(
    "update application_match_options set released_at = now(), released_by_name = $3 where id = $1 and application_id = $2 and released_at is null and chosen_at is null",
    [Number(optionId), Number(applicationId), by?.name ?? null],
  );

  return rowCount === 1;
}

// Marks the option chosen. A claim: answers false when the option is no longer open (chosen or released by someone else
// at the same time). The caller releases the other options once the choice is saved (releaseAll).
export async function chooseOption(applicationId, optionId, by) {
  const { rowCount } = await query(
    "update application_match_options set chosen_at = now(), chosen_by_name = $3 where id = $1 and application_id = $2 and released_at is null and chosen_at is null",
    [Number(optionId), Number(applicationId), by?.name ?? null],
  );

  return rowCount === 1;
}

// Gives back a claim made by chooseOption when the choice could not be saved.
export async function unchooseOption(optionId) {
  await query("update application_match_options set chosen_at = null, chosen_by_name = null where id = $1", [Number(optionId)]);
}

// Releases every open option of an application (it was withdrawn, rejected or approved), except `except`.
export async function releaseAll(applicationId, by, { except = null } = {}) {
  await query(
    "update application_match_options set released_at = now(), released_by_name = $2 where application_id = $1 and released_at is null and chosen_at is null and ($3::bigint is null or id <> $3)",
    [Number(applicationId), by?.name ?? null, except === null ? null : Number(except)],
  );
}
