// One-off: adds the columns for Mia's brief (section 2, 30 Nov 2026) to the
// Cats board: "Cat Code" (text), the short readable Cat ID such as C-0127 that
// is shown next to the cat's name, and "Date into Foster" (date), from which
// the 3 months in foster of the listing check are counted. The long Monday
// item id column titled "Cat ID" is left as it is. Prints the new ids for
// src/constants/boards/cats.js; then run `node scripts/databaseSchema.js
// --refresh` so the database gets the columns.
//
//   node scripts/createCatCodeColumns.js
//
// Safe to re-run: a column with the same title and type is reused.
import "dotenv/config";
import { CATS } from "../../src/constants/boards/cats.js";
import { mondayDirectRequest as monday } from "../mondayClient.js";

const NEW_COLUMNS = [
  { key: "CAT_CODE", title: "Cat Code", type: "text", description: "The short readable Cat ID, for example C-0127. Made by Oriel, do not edit." },
  { key: "DATE_INTO_FOSTER", title: "Date into Foster", type: "date", description: "The day the cat went into foster. The listing check needs 3 months from it." },
  { key: "LISTED_BEFORE_ORIEL", title: "Listed Before Oriel", type: "checkbox", description: "Ticked for a cat that was on the website before Oriel, while its details are still to collect. It skips the Adoption Ready check and writes no advert." },
];

async function columns() {
  const { boards } = await monday(`query ($id: [ID!]) { boards(ids: $id) { columns { id title type } } }`, { id: [CATS.BOARD_ID] });

  return boards[0].columns;
}

let current = await columns();
const lines = [];

for (const { key, title, type, description } of NEW_COLUMNS) {
  let column = current.find((candidate) => candidate.title === title);

  if (column && column.type !== type) {
    console.error(`"${title}" exists but is a ${column.type} column, not ${type}. Rename it on Monday first.`);
    process.exit(1);
  }

  if (column) {
    console.log(`Already exists: ${title} (${column.id})`);
  } else {
    const { create_column: created } = await monday(
      `mutation ($boardId: ID!, $title: String!, $description: String) {
        create_column(board_id: $boardId, title: $title, column_type: ${type}, description: $description) { id }
      }`,
      { boardId: CATS.BOARD_ID, title, description },
    );

    column = { id: created.id };
    console.log(`Created: ${title} (${column.id})`);
    current = await columns();
  }

  lines.push(`    ${key}: "${column.id}", // ${title} | ${type}`);
}

console.log(`\nIn src/constants/boards/cats.js:\n${lines.join("\n")}`);
