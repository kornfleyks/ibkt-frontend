import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import multer from "multer";

// Where a home video waits while it is sent to Monday (docs/application-flow.md). The video is written to a temporary file
// as it arrives, so the server's memory is not used for it, and the file is deleted as soon as the request ends, whether the
// upload to Monday worked or not. A file left by a crash or a dropped connection is removed when the server starts and
// before the next upload.

export const VIDEO_MAX_BYTES = 250 * 1024 * 1024;

const DIR = path.join(os.tmpdir(), "ibkt-home-videos");
const STALE_MS = 60 * 60 * 1000;
// Enough for the signature checks in fileSignature.js, which only read the first bytes.
const HEAD_BYTES = 4096;

fs.mkdirSync(DIR, { recursive: true });

// Removes the files in the folder older than `olderThanMs` (0 removes all). Never throws.
export function purgeVideoTemp(olderThanMs = STALE_MS) {
  try {
    for (const name of fs.readdirSync(DIR)) {
      const file = path.join(DIR, name);

      try {
        if (Date.now() - fs.statSync(file).mtimeMs >= olderThanMs) fs.unlinkSync(file);
      } catch {
        // Already gone, or in use: the next sweep tries again.
      }
    }
  } catch (err) {
    console.error("Home video: couldn't clean the temporary folder.", err.message);
  }
}

// The upload middleware: one file, written to the temporary folder under a random name.
export const videoUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, done) => done(null, DIR),
    filename: (req, file, done) => done(null, `${crypto.randomUUID()}.part`),
  }),
  limits: { fileSize: VIDEO_MAX_BYTES, files: 1 },
  defParamCharset: "utf8",
});

// The first bytes of the temporary file, for the content check.
export async function readHead(file) {
  const handle = await fs.promises.open(file.path, "r");

  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(HEAD_BYTES), 0, HEAD_BYTES, 0);

    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

// Deletes the temporary file of a request. Never throws.
export async function removeVideoTemp(file) {
  if (!file?.path) return;

  await fs.promises.unlink(file.path).catch(() => {});
}
