// One-off: adds the columns for Form B, the cat form (client brief, 2 Dec 2026),
// to the Cats board. The list is NEW_PROFILE_COLUMNS in
// src/constants/catProfile.js. Then it writes the ids of the columns to
// src/constants/boards/catProfileColumns.js, which server/cats.js reads.
// Run `node scripts/databaseSchema.js --refresh` afterwards so the database gets
// the columns.
//
//   node scripts/createCatProfileColumns.js           shows what would be created, changes nothing
//   node scripts/createCatProfileColumns.js --apply   creates the missing columns on Monday
//
// Safe to re-run: a column with the same title and type is reused, and a
// column with the same title and another type stops the script.
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CATS } from "../../src/constants/boards/cats.js";
import { NEW_PROFILE_COLUMNS } from "../../src/constants/catProfile.js";
import { mondayDirectRequest as monday } from "../mondayClient.js";

const apply = process.argv.includes("--apply");
const OUTPUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "src", "constants", "boards", "catProfileColumns.js");
const MONDAY_TYPE = { text: "text", long_text: "long_text", date: "date", checkbox: "checkbox" };

async function columns() {
  const { boards } = await monday(`query ($id: [ID!]) { boards(ids: $id) { columns { id title type } } }`, { id: [CATS.BOARD_ID] });

  return boards[0].columns;
}

let current = await columns();
const ids = {};
let toCreate = 0;

for (const { key, column } of NEW_PROFILE_COLUMNS) {
  const found = current.find((candidate) => candidate.title === column.title);

  if (found && found.type !== MONDAY_TYPE[column.type]) {
    console.error(`"${column.title}" exists but is a ${found.type} column, not ${column.type}. Rename it on Monday first.`);
    process.exit(1);
  }

  if (found) {
    console.log(`Already exists: ${column.title} (${found.id})`);
    ids[key] = found.id;
    continue;
  }

  toCreate += 1;

  if (!apply) {
    console.log(`Would create: ${column.title} (${column.type})`);
    continue;
  }

  const { create_column: created } = await monday(
    `mutation ($boardId: ID!, $title: String!, $description: String) {
      create_column(board_id: $boardId, title: $title, column_type: ${MONDAY_TYPE[column.type]}, description: $description) { id }
    }`,
    { boardId: CATS.BOARD_ID, title: column.title, description: "From Form B, the cat form (2 Dec 2026). Filled in by the Rescue Partner." },
  );

  console.log(`Created: ${column.title} (${created.id})`);
  ids[key] = created.id;
}

if (!apply) {
  console.log(`\n${toCreate} column(s) would be created. Run again with --apply to create them.`);
  process.exit(0);
}

const lines = NEW_PROFILE_COLUMNS.map(({ key, column }) => `  ${key}: { id: "${ids[key]}", type: "${column.type}", title: ${JSON.stringify(column.title)} },`);

fs.writeFileSync(
  OUTPUT,
  `// The columns that Form B added to the Cats board (scripts/createCatProfileColumns.js).\n// Made by the script: do not edit by hand.\nexport const CAT_PROFILE_COLUMNS = {\n${lines.join("\n")}\n};\n`,
);
console.log(`\nWrote ${path.relative(process.cwd(), OUTPUT)} (${lines.length} columns). Now run: node scripts/databaseSchema.js --refresh`);
