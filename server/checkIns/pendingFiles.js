import { CATS } from "../../src/constants/boards/cats.js";
import { refreshFileCopy } from "../database/fileCopies.js";
import { clearCache } from "../mondayCache.js";
import { setColumnFiles, readFileColumn, filesOf } from "../mondayFiles.js";

// The cat's pending files column (Foster Uploads) holds the files that people sent with a
// check-in until Mia accepts the update (checkIns/routes.js). This takes files out of it again.
const PENDING_COLUMN = CATS.COLUMNS.FOSTER_UPLOADS;

// Removes the files with these asset ids from the cat's pending column and leaves the others.
export async function removeFromPendingColumn(catId, assetIds) {
  const drop = new Set(assetIds.map(String));

  if (drop.size === 0) return;

  const inPending = filesOf(await readFileColumn(catId, PENDING_COLUMN));
  const remaining = inPending.filter((file) => !drop.has(String(file.assetId)));

  if (remaining.length === inPending.length) return;

  await setColumnFiles(CATS.BOARD_ID, catId, PENDING_COLUMN, remaining.map(({ assetId, name }) => ({ assetId, name })));
  await refreshFileCopy(catId, PENDING_COLUMN);
  clearCache([CATS.BOARD_ID]);
}
