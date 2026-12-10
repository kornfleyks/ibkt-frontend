import { query } from "../database/db.js";

// The note that a home assessment was done in person (client answer of 10 Dec 2026: the home video is the standard home
// assessment, and staff can record that a visit took place instead). One row for each application, in the
// application_home_visits table (scripts/databaseSchema.js). App-only: never sent to Monday.

function toVisit(row) {
  return {
    visitedOn: new Date(row.visited_on).toISOString().slice(0, 10),
    note: row.note ?? "",
    updatedBy: row.updated_by_name ?? "",
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

// The visit, or null when none was recorded.
export async function getHomeVisit(applicationId) {
  const { rows } = await query("select * from application_home_visits where monday_item_id = $1", [Number(applicationId)]);

  return rows[0] ? toVisit(rows[0]) : null;
}

export async function saveHomeVisit({ applicationId, visitedOn, note, by }) {
  const { rows } = await query(
    `insert into application_home_visits (monday_item_id, visited_on, note, updated_by_id, updated_by_name)
     values ($1, $2, $3, $4, $5)
     on conflict (monday_item_id) do update
       set visited_on = excluded.visited_on, note = excluded.note, updated_by_id = excluded.updated_by_id,
           updated_by_name = excluded.updated_by_name, updated_at = now()
     returning *`,
    [Number(applicationId), visitedOn, note || null, by.id, by.name],
  );

  return toVisit(rows[0]);
}

// Answers whether there was a visit to remove.
export async function clearHomeVisit(applicationId) {
  const { rowCount } = await query("delete from application_home_visits where monday_item_id = $1", [Number(applicationId)]);

  return rowCount > 0;
}
