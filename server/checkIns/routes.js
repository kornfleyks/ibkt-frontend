import { CATS } from "../../src/constants/boards/cats.js";
import { CATS_STATUS_OPTIONS } from "../../src/constants/statuses/catsStatuses.js";
import { NOTIFICATIONS_STATUS_OPTIONS } from "../../src/constants/statuses/notificationsStatuses.js";
import { ADOPTION_READY_STATUS } from "../../src/constants/catReadiness.js";
import { PORTAL_FILE_RULES } from "../../src/constants/rescuerPortal.js";
import { UPDATE_FLAG } from "../../src/constants/catUpdates.js";
import { checkInErrors, cleanCheckInAnswers, hasNews, isUrgent, STILL_WITH } from "../../src/constants/catCheckIn.js";
import { ROLES } from "../../src/constants/roles.js";
import { requireSuperAdmin } from "../auth.js";
import { actorOf, InputError } from "../database/boardRecords.js";
import { refreshFileCopy } from "../database/fileCopies.js";
import { clearCache } from "../mondayCache.js";
import { addFileToColumn, setColumnFiles, readFileColumn, filesOf } from "../mondayFiles.js";
import { uploadProblem } from "../fileSignature.js";
import { logActivity } from "../activityLog.js";
import { changeCat, getCat, listCats, setUpdateFlag } from "../cats.js";
import { recordReceived } from "../catUpdates/clockStore.js";
import { redraftForUpdate } from "../adverts/generate.js";
import { advertSubject } from "../adverts/group.js";
import { notifySuperAdmins } from "../notifySuperAdmins.js";
import { handle, PortalError, onlyInDatabase, ownCat, upload } from "../rescuerPortal/routes.js";
import { createCheckIn, findByCode, getCheckIn, markOpened, submitAnswers, addPendingFile, listForReview, decide, countRecentOnDemand } from "./store.js";
import { removeFromPendingColumn } from "./pendingFiles.js";

// Form C, the check-ins about listed cats (docs/cat-checkins.md). The schedule
// (schedule.js) emails the Rescue Partner; the partner may forward the link to the
// foster, so the code in the address is the only credential. The answers wait for
// Mia: nothing changes on the cat until a Super Admin accepts them.
//
// Public (the rate limiter of /api/public applies):
//   GET  /api/public/cat-checkin/:code           { catName, answered, expiresAt, filesAdded }
//   POST /api/public/cat-checkin/:code           { answers: { stillWith, otherText?, howDoing?, health?, behaviour?, anythingElse? } }
//   POST /api/public/cat-checkin/:code/files     multipart { kind: photos | videos | medicalDocuments, file }
//
// Rescue Partner (signed in; their own cats, after the cat form is closed):
//   POST /api/rescuer-portal/cats/:id/update-link   "Send an update": makes a check-in the partner fills in now -> { code }
//
// Staff:
//   GET  /api/check-ins/review                   Admins: the answers waiting for Mia and the ones decided lately
//   POST /api/check-ins/:id/accept               Super Admin: writes the news onto the cat -> { ok, notes: [...] }
//   POST /api/check-ins/:id/dismiss              Super Admin: { note? } leaves the cat as it is

const STATUS = CATS_STATUS_OPTIONS.STATUS;
const CODE_PATTERN = /^[A-Za-z0-9_-]{20,100}$/;
const GONE = "This link has expired. Ask the person who sent it, or IBKT, for a new one.";
const FILE_KINDS = ["photos", "videos", "medicalDocuments"];
const MAX_PENDING_FILES = 15;
const MAX_ON_DEMAND_PER_DAY = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
const NOTE_MAX = 500;
const MB = 1024 * 1024;

const TARGET_COLUMNS = { photos: CATS.COLUMNS.PHOTOS, videos: CATS.COLUMNS.VIDEOS, medicalDocuments: CATS.COLUMNS.MEDICAL_DOCUMENTS };
const PENDING_COLUMN = CATS.COLUMNS.FOSTER_UPLOADS;

function validCode(req, res, next) {
  if (CODE_PATTERN.test(String(req.params.code))) return next();

  res.status(404).json({ error: GONE });
}

function onlyRescuers(req, res, next) {
  if (req.user?.role !== ROLES.RESCUER) return res.status(403).json({ error: "Only rescuers can use this." });

  next();
}

// The check-in of a link and its cat, or throws.
async function openCheckIn(code) {
  const checkIn = await findByCode(code);

  if (!checkIn) throw new PortalError(GONE, 404);

  const lead = await getCat(checkIn.catId);

  if (!lead) throw new PortalError(GONE, 404);

  // A bonded group answers together: `cat` is the lead with the names of the whole group.
  return { checkIn, cat: await advertSubject(lead) };
}

// One file for a check-in goes to the cat's pending column, not to its Photos, Videos or
// Medical Documents: it only moves there when Mia accepts the update.
async function storePendingFile({ cat, checkIn, kind, file }) {
  if (!FILE_KINDS.includes(kind)) throw new InputError("kind must be photos, videos or medicalDocuments.");
  if (!file) throw new InputError("A file is required.");

  const rule = PORTAL_FILE_RULES[kind];

  const extension = file.originalname.split(".").pop()?.toLowerCase();

  if (!rule.extensions.includes(extension)) throw new InputError(`Allowed file types: ${rule.extensions.join(", ")}.`);

  const problem = uploadProblem(file.buffer, extension);

  if (problem) throw new InputError(problem);
  if (file.size > rule.maxBytes) throw new InputError(`That file is larger than ${rule.maxBytes / MB} MB.`);
  if (checkIn.pendingFiles.length >= MAX_PENDING_FILES) throw new InputError(`You can add up to ${MAX_PENDING_FILES} files to one update.`);
  if (checkIn.status !== "sent") throw new PortalError("This update was already sent. Ask for a new link to add more.", 409);

  let assetId;

  try {
    assetId = await addFileToColumn(cat.id, PENDING_COLUMN, file);
  } catch (err) {
    if (err.rateLimited) throw err;
    if (err.mondayErrors) throw new PortalError("Monday couldn't accept that file. Try again.", 502);

    throw err;
  }

  // The cap is checked again in the update. A parallel upload that lost takes its file back out.
  if (!(await addPendingFile(checkIn.id, { assetId, name: file.originalname, kind }, MAX_PENDING_FILES))) {
    await removeFromPendingColumn(cat.id, [assetId]).catch((err) => console.error("Check-in: couldn't take back a file.", err.message));

    throw new InputError(`You can add up to ${MAX_PENDING_FILES} files to one update.`);
  }

  clearCache([CATS.BOARD_ID]);
  await refreshFileCopy(cat.id, PENDING_COLUMN);

  return { id: assetId };
}

// A line of the update for the cat's notes, or "" when the sender wrote nothing.
function noteOf(checkIn, about = null) {
  const a = checkIn.answers ?? {};
  const parts = [
    a.howDoing && `How the cat is: ${a.howDoing}`,
    hasNews(a.health) && `Health: ${a.health}`,
    hasNews(a.behaviour) && `Behaviour: ${a.behaviour}`,
    hasNews(a.anythingElse) && `Other: ${a.anythingElse}`,
  ].filter(Boolean);

  if (!parts.length) return "";

  const day = new Date(checkIn.answeredAt ?? Date.now()).toISOString().slice(0, 10).split("-").reverse().join("/");

  return `Update of ${day}${about ? ` for ${about}` : ""}${checkIn.recipientName ? ` (from ${checkIn.recipientName})` : ""}: ${parts.join(" ")}`;
}

// Moves the files of a check-in from the cat's pending column into its own columns.
// Resolves to how many were moved. Safe to run again.
async function movePendingFiles(cat, checkIn) {
  if (!checkIn.pendingFiles.length) return 0;

  const inPending = filesOf(await readFileColumn(cat.id, PENDING_COLUMN));
  const mine = new Set(checkIn.pendingFiles.map((file) => String(file.assetId)));
  const wanted = inPending.filter((file) => mine.has(String(file.assetId)));
  const kindOf = new Map(checkIn.pendingFiles.map((file) => [String(file.assetId), file.kind]));
  let moved = 0;

  for (const kind of FILE_KINDS) {
    const toCopy = wanted.filter((file) => kindOf.get(String(file.assetId)) === kind);

    if (!toCopy.length) continue;

    const existing = filesOf(await readFileColumn(cat.id, TARGET_COLUMNS[kind])).map(({ assetId, name }) => ({ assetId, name }));

    // Monday copies each file into the new column with a new asset id.
    await setColumnFiles(CATS.BOARD_ID, cat.id, TARGET_COLUMNS[kind], [...existing, ...toCopy.map(({ assetId, name }) => ({ assetId, name }))]);
    await refreshFileCopy(cat.id, TARGET_COLUMNS[kind]);
    moved += toCopy.length;
  }

  // The pending column keeps only what is not part of this check-in.
  await setColumnFiles(CATS.BOARD_ID, cat.id, PENDING_COLUMN, inPending.filter((file) => !mine.has(String(file.assetId))).map(({ assetId, name }) => ({ assetId, name })));
  await refreshFileCopy(cat.id, PENDING_COLUMN);
  clearCache([CATS.BOARD_ID]);

  return moved;
}

// The name of a check-in's cat for Mia's list: "Luca and Leo" for a bonded group.
function groupNameOf(catId, catOf) {
  const cat = catOf.get(catId);

  if (!cat) return "Unknown cat";

  const others = (cat.bondedWithIds ?? []).map((id) => catOf.get(String(id))).filter(Boolean);

  return [cat, ...others].map((member) => member.name).join(" and ");
}

// Writes an accepted check-in onto the cat. Resolves to the notes Mia is shown.
export async function applyCheckIn(checkIn, actor) {
  const lead = await getCat(checkIn.catId);
  const notes = [];

  if (!lead) throw new PortalError("The cat of this update no longer exists.", 404);

  // A bonded group answers together (brief 2.7): the news goes onto every cat of it, the files to the lead cat, and the
  // advert is redrafted once, as it is one advert.
  const subject = await advertSubject(lead);
  const members = subject.cats ?? [lead];
  const group = Boolean(subject.cats);
  const note = noteOf(checkIn, group ? subject.name : null);

  if (note) {
    for (const member of members) {
      const current = member.specialNotes && member.specialNotes !== "N/A" ? member.specialNotes : "";

      await changeCat(actor, member.id, { specialNotes: [current, note].filter(Boolean).join("\n").slice(0, 4000) });
    }

    notes.push(group ? `The news was added to the Special Notes of ${subject.name}.` : "The news was added to the cat's Special Notes.");
  }

  const moved = await movePendingFiles(lead, checkIn);

  if (moved) notes.push(`${moved} new file(s) were added to ${group ? `${lead.name}'s` : "the cat's"} photos, videos and documents.`);

  // The 3-monthly update clock restarts: this is the update. For every cat of the group.
  for (const member of members) {
    if (member.status !== ADOPTION_READY_STATUS) continue;

    await recordReceived(member.id, { note: "Check-in accepted", by: actor.name });
    await setUpdateFlag(actor, member.id, UPDATE_FLAG.RECEIVED);
  }

  // News about health or behaviour may change what the advert says: Queenie writes a new version from the
  // live advert, which Mia checks and approves. The live advert stays live meanwhile.
  if (note && (hasNews(checkIn.answers?.health) || hasNews(checkIn.answers?.behaviour) || checkIn.answers?.howDoing)) {
    redraftForUpdate(await getCat(lead.id), note, actor.name).then((done) => {
      if (!done) console.log(`Check-in: no new advert version was written for cat ${lead.id} (no live advert, or adverts are off).`);
    });
    notes.push("If there is a live advert, a new version is being written. Check it on the Advert tab, where the live advert is marked \"needs review\".");
  }

  if (checkIn.answers?.stillWith && checkIn.answers.stillWith !== STILL_WITH.YES) {
    notes.push(group ? "The cats are no longer with the partner. Set the status of each cat yourself on its page." : "The cat is no longer with the partner. Set the cat's status yourself on its page.");
  }

  for (const member of members) {
    logActivity({
      actorId: actor.id,
      actorName: actor.name,
      boardId: CATS.BOARD_ID,
      boardName: "Cats",
      itemId: member.id,
      itemName: member.name,
      actionType: "Updated",
      description: `${actor.name} accepted the check-in update for ${group ? subject.name : member.name}`,
      fieldChanged: "Check-in",
    });
  }

  return notes;
}

export function registerCheckInRoutes(app, { requireAuth, requireAdmin, requireAnyAuth }) {
  app.get("/api/public/cat-checkin/:code", validCode, onlyInDatabase, (req, res) =>
    handle(
      res,
      async () => {
        const { checkIn, cat } = await openCheckIn(req.params.code);

        await markOpened(checkIn.id);

        return { catName: cat.name, group: Boolean(cat.cats), answered: checkIn.status !== "sent", expiresAt: checkIn.expiresAt, filesAdded: checkIn.pendingFiles.length };
      },
      "cat check-in",
    ),
  );

  app.post("/api/public/cat-checkin/:code", validCode, onlyInDatabase, (req, res) =>
    handle(
      res,
      async () => {
        const { checkIn, cat } = await openCheckIn(req.params.code);

        if (checkIn.status !== "sent") throw new PortalError("This update was already sent. Thank you!", 409);

        const raw = req.body?.answers;

        if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new PortalError("The answers are missing.", 400);

        const errors = checkInErrors(raw);

        if (Object.keys(errors).length > 0) throw new PortalError(Object.values(errors)[0], 400);

        const answers = cleanCheckInAnswers(raw);
        const urgent = isUrgent(answers);

        if (!(await submitAnswers(checkIn.id, { answers, urgent }))) throw new PortalError("This update was already sent. Thank you!", 409);

        // The bell for Mia, straight away; an urgent one says so.
        notifySuperAdmins({
          type: NOTIFICATIONS_STATUS_OPTIONS.TYPE.CAT_UPDATE_TO_REVIEW,
          message: `${urgent ? "Urgent: " : ""}update for ${cat.name}${answers.stillWith !== STILL_WITH.YES ? ` (${answers.stillWith.toLowerCase()})` : hasNews(answers.health) ? " (health news)" : ""}`,
          actor: { id: `checkin-${checkIn.id}`, name: checkIn.recipientName ?? "Rescue Partner" },
          target: { boardId: CATS.BOARD_ID, itemId: cat.id, name: cat.name },
          link: "/updates",
        });

        return { ok: true };
      },
      "cat check-in answer",
    ),
  );

  app.post(
    "/api/public/cat-checkin/:code/files",
    validCode,
    onlyInDatabase,
    (req, res, next) =>
      upload.single("file")(req, res, (err) => {
        if (!err) return next();

        res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: err.code === "LIMIT_FILE_SIZE" ? "That file is too large." : "The upload failed." });
      }),
    (req, res) =>
      handle(
        res,
        async () => {
          const { checkIn, cat } = await openCheckIn(req.params.code);

          return storePendingFile({ cat, checkIn, kind: req.body?.kind, file: req.file });
        },
        "cat check-in file",
      ),
  );

  // "Send an update": the partner has news at any time. The same form, made now.
  app.post("/api/rescuer-portal/cats/:id/update-link", requireAnyAuth, onlyRescuers, onlyInDatabase, (req, res) =>
    handle(
      res,
      async () => {
        // A bonded group has one check-in, kept under its lowest cat id.
        const cat = await advertSubject(await ownCat(req, req.params.id));

        if (cat.status === STATUS.INTAKE) throw new PortalError("Use the cat's form to add news while IBKT has not started on the cat.", 409);
        if ((await countRecentOnDemand(cat.id, DAY_MS)) >= MAX_ON_DEMAND_PER_DAY) throw new PortalError("You have sent a lot of updates for this cat today. Try again tomorrow.", 429);

        const made = await createCheckIn({ catId: cat.id, recipientEmail: req.user.email ?? null, recipientName: req.user.firstName ?? null, source: "partner" });

        return { code: made.code };
      },
      "cat update link",
    ),
  );

  app.get("/api/check-ins/review", requireAuth, requireAdmin, onlyInDatabase, (req, res) =>
    handle(
      res,
      async () => {
        const [rows, cats] = await Promise.all([listForReview(), listCats()]);
        const catOf = new Map(cats.map((cat) => [cat.id, cat]));

        return {
          items: rows.map((row) => ({
            ...row,
            catName: groupNameOf(row.catId, catOf),
            catCode: catOf.get(row.catId)?.catCode || null,
            catStatus: catOf.get(row.catId)?.status ?? null,
          })),
        };
      },
      "check-in review",
    ),
  );

  app.post("/api/check-ins/:id/accept", requireAuth, requireSuperAdmin, onlyInDatabase, (req, res) =>
    handle(
      res,
      async () => {
        if (!/^\d{1,18}$/.test(req.params.id)) throw new PortalError("Update not found.", 404);

        const current = await getCheckIn(req.params.id);

        if (!current) throw new PortalError("Update not found.", 404);

        const actor = actorOf(req);
        // Decided first, so two clicks do not write the news twice.
        const decided = await decide(current.id, { status: "accepted", by: actor.name });

        if (!decided) throw new PortalError("This update was already decided.", 409);

        const notes = await applyCheckIn(decided, actor);

        return { ok: true, notes };
      },
      "check-in accept",
    ),
  );

  app.post("/api/check-ins/:id/dismiss", requireAuth, requireSuperAdmin, onlyInDatabase, (req, res) =>
    handle(
      res,
      async () => {
        if (!/^\d{1,18}$/.test(req.params.id)) throw new PortalError("Update not found.", 404);

        const note = typeof req.body?.note === "string" ? req.body.note.trim() : "";

        if (note.length > NOTE_MAX) throw new PortalError(`The note can be at most ${NOTE_MAX} characters.`, 400);

        const decided = await decide(req.params.id, { status: "dismissed", by: actorOf(req).name, notes: note || null });

        if (!decided) throw new PortalError("This update was already decided, or does not exist.", 409);

        // The files that came with it are not kept on the cat.
        await removeFromPendingColumn(decided.catId, decided.pendingFiles.map((file) => file.assetId)).catch((err) =>
          console.error("Check-in: couldn't remove the files of a dismissed update.", err.message),
        );

        return { ok: true };
      },
      "check-in dismiss",
    ),
  );
}

