import { query } from "./database/db.js";

// The short readable Cat ID of every cat, for example C-0127 (client brief, 29
// Nov 2026). It is shown next to the cat's name, so that people can read, search
// and quote it, and it is never part of a web address: the long Monday item id
// stays the address of the cat. Numbers come from the database sequence
// cat_code_seq (scripts/databaseSchema.js), so two cats never get the same one
// and a number is not used again, even when the cat could not be saved.

const CODE_PATTERN = /^C-\d{4,}$/;

export const isCatCode = (value) => CODE_PATTERN.test(String(value ?? ""));

export function formatCatCode(number) {
  return `C-${String(number).padStart(4, "0")}`;
}

export async function nextCatCode() {
  const { rows } = await query("select nextval('cat_code_seq') as number");

  return formatCatCode(rows[0].number);
}
