// One-off: gives every cat that has no Cat ID its short readable one (C-0001,
// C-0002, ...), oldest cat first, so that the cats added before the Cat ID
// existed are numbered in the order they were added (client brief, 29 Nov
// 2026). Run after scripts/createCatCodeColumns.js and
// `node scripts/databaseSchema.js --refresh`. Changes go through changeCat
// (server/cats.js), so each one is logged to the Activity Log and queued for
// Monday like any other edit. Safe to re-run: a cat that has a Cat ID is left
// alone. Without --apply it only prints what it would do.
//
//   node scripts/backfillCatCodes.js           (dry run)
//   node scripts/backfillCatCodes.js --apply
import "dotenv/config";
import { listCats, changeCat } from "../cats.js";
import { nextCatCode } from "../catCodes.js";
import { closeDatabase } from "../database/db.js";

const actor = { id: "system", name: "Cat ID migration script" };
const apply = process.argv.includes("--apply");

const cats = (await listCats()).filter((cat) => !cat.catCode).sort((a, b) => new Date(a.createdAt ?? 0) - new Date(b.createdAt ?? 0) || Number(a.id) - Number(b.id));

console.log(`${cats.length} cats have no Cat ID.${apply ? "" : " Dry run: nothing is changed."}`);

for (const cat of cats) {
  if (!apply) {
    console.log(`  would give a Cat ID to ${cat.name} (${cat.id}), added ${cat.createdAt ?? "unknown"}`);
    continue;
  }

  const catCode = await nextCatCode();

  await changeCat(actor, cat.id, { catCode });
  console.log(`  ${cat.name} (${cat.id}): ${catCode}`);
}

// logChanges (boardRecords.js) fires off the Activity Log insert without
// awaiting it, so wait for the last entry before the pool is closed.
await new Promise((resolve) => setTimeout(resolve, 2000));
await closeDatabase();
