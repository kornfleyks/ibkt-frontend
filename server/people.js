import { USERS } from "../src/constants/boards/users.js";
import { query, ident } from "./database/db.js";
import { boardFields } from "./database/boardStore.js";
import { answer } from "./httpAnswer.js";

// Which login belongs to a Rescuers or Fosters record. A cat holds the id of its Rescuers or Fosters record, but the page
// that shows the person (Rescuers or Fosters, opened with ?user=<id>) lists logins, so the link needs the login's id.
//
//   GET /api/people/board-links   { rescuers: { <Rescuers record id>: <login id> }, fosters: { <Fosters record id>: <login id> } }
//
// Admins only, like the pages the links open. Kept in the database only: on Monday mode the answer is empty and the names
// stay plain text.

async function boardLinks() {
  const users = await boardFields("users");
  const out = { rescuers: {}, fosters: {} };

  for (const [key, column] of [["rescuers", USERS.COLUMNS.LINKED_RESCUER], ["fosters", USERS.COLUMNS.LINKED_FOSTER]]) {
    const field = ident(users.field(column));
    const { rows } = await query(`select monday_item_id as id, ${field} as ids from ${ident(users.table)} where ${field} is not null`);

    for (const row of rows) for (const boardId of row.ids ?? []) out[key][String(boardId)] = String(row.id);
  }

  return out;
}

export function registerPeopleRoutes(app, { requireAuth, requireAdmin }) {
  app.get("/api/people/board-links", requireAuth, requireAdmin, (req, res) => answer(res, boardLinks().catch(() => ({ rescuers: {}, fosters: {} })), "people"));
}
