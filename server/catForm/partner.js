import { USERS } from "../../src/constants/boards/users.js";
import { query, ident } from "../database/db.js";
import { boardFields } from "../database/boardStore.js";
import { userById } from "../database/usersStore.js";

// The Rescue Partner (the signed-in user) whose login is linked to a rescuer record:
// { id, email, firstName } or null. Used to email the partner about a cat
// (catForm/chase.js, checkIns/).
export async function partnerOf(rescuerId) {
  if (!rescuerId) return null;

  const users = await boardFields("users");
  const { rows } = await query(`select monday_item_id from ${ident(users.table)} where $1 = any(${ident(users.field(USERS.COLUMNS.LINKED_RESCUER))}) limit 1`, [Number(rescuerId)]);

  if (!rows[0]) return null;

  const user = await userById(String(rows[0].monday_item_id));

  return user?.email ? { id: user.id, email: user.email, firstName: user.firstName } : null;
}
