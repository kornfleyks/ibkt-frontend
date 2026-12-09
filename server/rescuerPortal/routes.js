import multer from "multer";
import { uploadProblem } from "../fileSignature.js";
import { CATS } from "../../src/constants/boards/cats.js";
import { USERS } from "../../src/constants/boards/users.js";
import { RESCUERS } from "../../src/constants/boards/rescuers.js";
import { CATS_STATUS_OPTIONS } from "../../src/constants/statuses/catsStatuses.js";
import { ROLES } from "../../src/constants/roles.js";
import { query, ident } from "../database/db.js";
import { isDatabaseBoard } from "../database/switches.js";
import { boardFields, StoreError } from "../database/boardStore.js";
import { InputError, actorOf, optionLabels, send } from "../database/boardRecords.js";
import { createCatFromInput, listCats, getCat, linkBondedCats, changeCat, CREATE_FIELDS } from "../cats.js";
import { getMaxBondedCats } from "../appSettings.js";
import { addFileToColumn, setColumnFiles } from "../mondayFiles.js";
import { refreshFileCopy } from "../database/fileCopies.js";
import { clearCache } from "../mondayCache.js";
import { logActivity } from "../activityLog.js";
import { PORTAL_FILE_RULES, NEW_CATS_PER_DAY } from "../../src/constants/rescuerPortal.js";
import { readinessProblems } from "../../src/constants/catReadiness.js";
import { NOTIFICATIONS_STATUS_OPTIONS } from "../../src/constants/statuses/notificationsStatuses.js";
import { isSuperAdminRole } from "../../src/constants/roles.js";
import { getUserDirectory } from "../auth.js";
import { createNotification } from "../notifications.js";
import { notifySuperAdmins } from "../notifySuperAdmins.js";
import { profileValues, profileChanges } from "./catProfile.js";
import { latestByCat, invitationSummary } from "../catForm/invitations.js";
import { goingHomeContext, summaryOf } from "../goingHome/context.js";
import { liveVersion } from "../adverts/store.js";
import { advertSubject } from "../adverts/group.js";
import { ownCatsOf, tasksFor } from "../partnerDigest/sources.js";
import { dayOf, orderTasks } from "../partnerDigest/rules.js";

// The rescuer portal's server side (docs/rescuer-onboarding.md): what a
// signed-in Rescuer may do - add cats and see the ones they added.
//
//   GET  /api/rescuer-portal/options            { breed: [...], colour: [...], maxBondedCats }
//   GET  /api/rescuer-portal/cats               their cats, read-only summaries
//   POST /api/rescuer-portal/cats               { name, ...allowed fields }
//   POST /api/rescuer-portal/cat-group          { cats: [{ name, ...allowed fields }, ...] } added together as a bonded group
//   POST /api/rescuer-portal/cats/:id/files     multipart { kind, file }
//   GET  /api/rescuer-portal/cats/:id           Form B: the cat's answers, files and what is missing
//   POST /api/rescuer-portal/cats/:id           Form B "Save draft": { ...answers } written onto the cat while it is Intake
//   POST /api/rescuer-portal/cats/:id/submit    Form B "Submit": { confirmedBy, confirm: true }
//   DELETE /api/rescuer-portal/cats/:id/files/:kind/:assetId   removes one file while the cat is Intake
//
// Rescuers are refused everywhere else (requireAuth), so these use
// requireAnyAuth and check the role themselves. Who the rescuer is comes
// from their login (Users > Linked Rescuer) - never from the request - so
// nobody can add to, list or upload to someone else's cats.

const U = USERS.COLUMNS;
const R = RESCUERS.COLUMNS;
const C = CATS.COLUMNS;
const STATUS = CATS_STATUS_OPTIONS.STATUS;
const ID_PATTERN = /^\d+$/;

// What a rescuer may fill in: the staff Add Cat fields except the rescuer
// link (always themselves). Status is always Intake.
export const PORTAL_FIELDS = CREATE_FIELDS.filter((field) => field !== "rescuerId");

const DAY_MS = 24 * 60 * 60 * 1000;
const SHORT_TEXT = 255;
const LONG_TEXT = 4000;
const MAX_AGE = 40;
const MAX_TYPED = 100;
const MB = 1024 * 1024;

const LONG_TEXT_FIELDS = ["personalitySummary", "specialNotes", "medicalSummary"];
const SHORT_TEXT_FIELDS = ["fosterContact", "fosterLocation", "microchipNumber"];

// The shared caps (constants/rescuerPortal.js) with the Cats column each kind goes to.
const FILE_RULES = {
  photos: { ...PORTAL_FILE_RULES.photos, column: C.PHOTOS, field: "photos" },
  videos: { ...PORTAL_FILE_RULES.videos, column: C.VIDEOS, field: "videos" },
  medicalDocuments: { ...PORTAL_FILE_RULES.medicalDocuments, column: C.MEDICAL_DOCUMENTS, field: "medicalDocuments" },
  passportFile: { ...PORTAL_FILE_RULES.passportFile, column: C.PASSPORT_FILE, field: "passportFile" },
};

export const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * MB, files: 1 } });

export class PortalError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function onlyRescuers(req, res, next) {
  if (req.user?.role !== ROLES.RESCUER) return res.status(403).json({ error: "Only rescuers can use this." });

  next();
}

export function onlyInDatabase(req, res, next) {
  if (isDatabaseBoard("cats") && isDatabaseBoard("users") && isDatabaseBoard("rescuers")) return next();

  res.status(409).json({ error: "The rescuer portal needs Cats, Users and Rescuers kept in the database." });
}

// The Rescuers record linked to the signed-in rescuer's login, which must
// still be Active (staff can switch a rescuer off).
export async function myRescuerId(req) {
  const users = await boardFields("users");
  const { rows } = await query(`select ${ident(users.field(U.LINKED_RESCUER))} as ids from ${ident(users.table)} where monday_item_id = $1`, [Number(req.user.sub)]);
  const id = rows[0]?.ids?.[0];

  if (id === undefined || id === null) throw new PortalError("Your account isn't linked to a rescuer record. Contact IBKT.", 403);

  const rescuers = await boardFields("rescuers");
  const found = await query(`select ${ident(rescuers.field(R.STATUS))} as status from ${ident(rescuers.table)} where monday_item_id = $1`, [Number(id)]);

  if (found.rows[0]?.status !== "Active") throw new PortalError("Your rescuer record isn't active. Contact IBKT.", 403);

  return String(id);
}

// Runs a handler's work and answers: a PortalError's own status, 400 for
// bad input, a store error's status, 429 for Monday's rate limit, else 500.
export function handle(res, work, what) {
  work()
    .then((result) => res.json(result))
    .catch((err) => {
      if (err instanceof PortalError) return res.status(err.status).json({ error: err.message });
      if (err instanceof InputError) return res.status(400).json({ error: err.message });
      if (err instanceof StoreError) return res.status(err.status ?? 500).json({ error: err.message });
      if (err.rateLimited) return res.status(429).json({ error: err.message, retryAfterSeconds: err.retryAfterSeconds });

      console.error(what + ":", err);
      res.status(500).json({ error: "Something went wrong. Please try again." });
    });
}

export async function cleanCatInput(body) {
  const input = {};

  for (const field of PORTAL_FIELDS) {
    if (body[field] !== undefined && body[field] !== "") input[field] = body[field];
  }

  if (typeof input.name !== "string") input.name = body.name;

  for (const field of [...LONG_TEXT_FIELDS, ...SHORT_TEXT_FIELDS]) {
    if (input[field] === undefined) continue;

    if (typeof input[field] !== "string") throw new InputError(`${field} must be text.`);

    const max = LONG_TEXT_FIELDS.includes(field) ? LONG_TEXT : SHORT_TEXT;

    if (input[field].length > max) throw new InputError(`${field} must be under ${max} characters.`);
  }

  if (input.age !== undefined) {
    const age = Number(input.age);

    if (!Number.isFinite(age) || age < 0 || age > MAX_AGE) throw new InputError(`Age must be a number from 0 to ${MAX_AGE}.`);

    input.age = age;
  }

  // Dates come as YYYY-MM-DD and cannot be in the future.
  for (const field of ["dateOfBirth", "dateIntoFoster"]) {
    if (input[field] === undefined) continue;

    const day = String(input[field]);
    const parsed = new Date(`${day}T00:00:00Z`);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(parsed.getTime()) || parsed > new Date()) {
      throw new InputError(`${field === "dateOfBirth" ? "Date of birth" : "Date into foster"} must be a date that is not in the future.`);
    }

    input[field] = day;
  }

  // Breed and colour: from the lists as they are. Anything else a rescuer
  // typed is kept in the notes ("Breed: ...") and the dropdown left empty, so
  // nothing a rescuer types joins the lists staff share.
  const typed = [];

  for (const [field, label, column] of [["breed", "Breed", C.BREED], ["colour", "Colour", C.COLOUR]]) {
    if (input[field] === undefined) continue;

    if (typeof input[field] !== "string") throw new InputError(`${field} must be text.`);
    if (input[field].length > MAX_TYPED) throw new InputError(`${label} must be under ${MAX_TYPED} characters.`);

    if (!(await optionLabels("cats", column)).includes(input[field])) {
      typed.push(`${label}: ${input[field].trim()}`);
      delete input[field];
    }
  }

  if (typed.length) input.specialNotes = [...typed, input.specialNotes].filter(Boolean).join("\n");

  return input;
}

// Refuses when adding `adding` more cats would take this rescuer over the
// number of cats they may add in a day.
async function checkDailyLimit(rescuerId, adding) {
  const since = Date.now() - DAY_MS;
  const recent = (await listCats()).filter((cat) => cat.rescuerId === rescuerId && new Date(cat.createdAt ?? 0).getTime() > since).length;

  if (recent + adding > NEW_CATS_PER_DAY) throw new PortalError(`You can add up to ${NEW_CATS_PER_DAY} cats a day. Contact IBKT if you need more.`, 429);
}

export async function ownCat(req, id) {
  if (!ID_PATTERN.test(String(id))) throw new PortalError("Cat not found.", 404);

  const rescuerId = await myRescuerId(req);
  const cat = await getCat(id);

  if (!cat || cat.rescuerId !== rescuerId) throw new PortalError("Cat not found.", 404);

  return cat;
}

// Adds one uploaded file to a cat that is still Intake, within the caps
// (shared by the signed-in portal and the shared add cat link).
// kind: photos | videos | medicalDocuments. `who` is for the activity log.
// Resolves to { id } of the Monday asset.
export async function storeCatFile({ cat, kind, file, actor, who }) {
  const rule = Object.hasOwn(FILE_RULES, kind) ? FILE_RULES[kind] : undefined;

  if (!rule) throw new InputError("kind must be photos, videos, medicalDocuments or passportFile.");
  if (!file) throw new InputError("A file is required.");
  if (cat.status !== STATUS.INTAKE) throw new PortalError("Files can't be added once IBKT has started working on this cat. Contact IBKT.", 409);

  const extension = file.originalname.split(".").pop()?.toLowerCase();

  if (!rule.extensions.includes(extension)) throw new InputError(`Allowed file types: ${rule.extensions.join(", ")}.`);
  const problem = uploadProblem(file.buffer, extension);

  if (problem) throw new InputError(problem);
  if (file.size > rule.maxBytes) throw new InputError(`That file is larger than ${rule.maxBytes / MB} MB.`);
  if (cat[rule.field].length >= rule.max) throw new InputError(`You can add up to ${rule.max} ${kind === "photos" || kind === "videos" ? kind : "documents"} per cat.`);

  let assetId;

  try {
    assetId = await addFileToColumn(cat.id, rule.column, file);
  } catch (err) {
    if (err.rateLimited) throw err;
    if (err.mondayErrors) throw new PortalError("Monday couldn't accept that file. Try again.", 502);

    throw err;
  }

  clearCache([CATS.BOARD_ID]);
  await refreshFileCopy(cat.id, rule.column);

  logActivity({
    actorId: actor.id,
    actorName: actor.name,
    boardId: CATS.BOARD_ID,
    boardName: "Cats",
    itemId: cat.id,
    itemName: cat.name,
    actionType: "Updated",
    description: `${actor.name} (${who}) uploaded a file to ${kind} on ${cat.name}`,
    fieldChanged: kind,
    raw: { itemId: cat.id, fileName: file.originalname },
  });

  return { id: assetId };
}

// Every active Super Admin (Mia) gets a bell notification for a cat a Rescue
// Partner added. Never throws: the cat is already saved.
async function notifyStaffOfNewCats(req, cats) {
  try {
    const partner = `${req.user.firstName} ${req.user.lastName}`.trim() || "A rescue partner";
    const recipients = (await getUserDirectory()).filter((user) => isSuperAdminRole(user.role) && user.accountStatus === "Active");

    for (const cat of cats) {
      for (const recipient of recipients) {
        createNotification({
          recipientId: recipient.id,
          type: NOTIFICATIONS_STATUS_OPTIONS.TYPE.CAT_FROM_PARTNER,
          message: `${partner} added ${cat.name}`,
          actor: { id: String(req.user.sub), name: partner },
          target: { boardId: CATS.BOARD_ID, itemId: cat.id, name: cat.name },
          link: `/cats/${cat.id}`,
        });
      }
    }
  } catch (err) {
    console.error("Rescuer portal: couldn't notify the Super Admins of a new cat.", err.message);
  }
}

export function registerRescuerPortalRoutes(app, { requireAnyAuth }) {
  const guard = [requireAnyAuth, onlyRescuers, onlyInDatabase];

  app.get("/api/rescuer-portal/options", ...guard, (req, res) =>
    send(
      res,
      Promise.all([optionLabels("cats", C.BREED), optionLabels("cats", C.COLOUR), getMaxBondedCats()]).then(([breed, colour, maxBondedCats]) => ({ breed, colour, maxBondedCats })),
      "rescuer portal request",
    ),
  );

  // The tasks the partner owes, the same list as the daily email (partnerDigest/): [{ key, catId, catName, title, line, dueDate, state, path }].
  app.get("/api/rescuer-portal/tasks", ...guard, (req, res) =>
    handle(
      res,
      async () => {
        const rescuerId = await myRescuerId(req);

        return orderTasks(await tasksFor(ownCatsOf(await listCats(), rescuerId)), dayOf(Date.now())).map(({ buttonLabel, ...task }) => task);
      },
      "rescuer portal request",
    ),
  );

  app.get("/api/rescuer-portal/cats", ...guard, (req, res) =>
    handle(
      res,
      async () => {
        const rescuerId = await myRescuerId(req);

        const own = (await listCats()).filter((cat) => cat.rescuerId === rescuerId);
        const invitations = await latestByCat(own.map((cat) => cat.id));
        // For a cat whose adoption is confirmed: how far its going-home checklist is (goingHome/).
        const goingHome = await Promise.all(
          own.map((cat) =>
            cat.linkedAdopterId && [STATUS.RESERVED, STATUS.ADOPTED].includes(cat.status)
              ? goingHomeContext(cat.id).then(summaryOf).catch((err) => (console.error("Going home: a summary failed.", err.message), { active: false }))
              : { active: false },
          ),
        );

        // Whether IBKT has approved an advert for the cat (a bonded group has one, under its lowest cat id), so the card can offer it.
        const adverts = await Promise.all(
          own.map((cat) =>
            cat.status === STATUS.INTAKE
              ? false
              : advertSubject(cat)
                  .then((subject) => liveVersion(subject.id))
                  .then(Boolean)
                  .catch((err) => (console.error("Rescuer portal: the advert of a cat could not be checked.", err.message), false)),
          ),
        );

        return own
          .map((cat, index) => ({ cat, goingHome: goingHome[index], advertLive: adverts[index] }))
          .sort((a, b) => new Date(b.cat.createdAt ?? 0) - new Date(a.cat.createdAt ?? 0))
          .map(({ cat, goingHome: summary, advertLive }) => ({
            goingHome: summary,
            advertLive,
            id: cat.id,
            name: cat.name,
            catCode: cat.catCode || null,
            status: cat.status,
            // What is still needed before the cat can be listed, for a cat IBKT has not picked up yet.
            missing: cat.status === STATUS.INTAKE ? readinessProblems(cat).map((problem) => (problem.detail ? `${problem.label} (${problem.detail})` : problem.label)) : [],
            addedAt: cat.createdAt,
            photoCount: cat.photos.length,
            videoCount: cat.videos.length,
            documentCount: cat.medicalDocuments.length + (cat.passportFile?.length ?? 0),
            // The form and the files can still be changed while staff haven't picked the cat up.
            canAddFiles: cat.status === STATUS.INTAKE,
            formSubmitted: Boolean(cat.formSubmittedAt),
            invitation: invitationSummary(invitations[cat.id]),
          }));
      },
      "rescuer portal request",
    ),
  );

  app.post("/api/rescuer-portal/cats", ...guard, (req, res) =>
    handle(
      res,
      async () => {
        const rescuerId = await myRescuerId(req);

        await checkDailyLimit(rescuerId, 1);

        const input = await cleanCatInput(req.body ?? {});
        const cat = await createCatFromInput(actorOf(req), input, { fields: PORTAL_FIELDS, rescuerId });

        notifyStaffOfNewCats(req, [cat]);

        return { id: cat.id, name: cat.name };
      },
      "rescuer portal request",
    ),
  );

  // Body: { cats: [{ name, ...allowed fields }, ...] } with at least two cats
  // and at most the Max Bonded Cats setting. Adds the cats together and links
  // them as one bonded group, as the staff Add Cat form does. Everything is
  // checked before the first cat is made. Resolves to { cats: [{ id, name }] }
  // in the order sent, so the page can upload each cat's files.
  app.post("/api/rescuer-portal/cat-group", ...guard, (req, res) =>
    handle(
      res,
      async () => {
        const rescuerId = await myRescuerId(req);
        const bodies = req.body?.cats;

        if (!Array.isArray(bodies) || bodies.length < 2) throw new PortalError("Send at least two cats to add them together.", 400);

        const max = await getMaxBondedCats();

        if (bodies.length > max) throw new PortalError(`A bonded group can have at most ${max} cats.`, 400);

        await checkDailyLimit(rescuerId, bodies.length);

        const inputs = [];

        for (const [index, body] of bodies.entries()) {
          if (!body || typeof body !== "object" || Array.isArray(body)) throw new PortalError(`Cat ${index + 1} is not valid.`, 400);

          const input = await cleanCatInput(body);

          if (typeof input.name !== "string" || !input.name.trim()) throw new PortalError(`Cat ${index + 1} needs a name.`, 400);

          inputs.push(input);
        }

        const actor = actorOf(req);
        const created = [];

        try {
          for (const input of inputs) created.push(await createCatFromInput(actor, input, { fields: PORTAL_FIELDS, rescuerId }));

          await linkBondedCats(actor, created.map((cat) => cat.id));
          notifyStaffOfNewCats(req, created);
        } catch (err) {
          // Nothing made yet: the caller's own error. Otherwise say what exists.
          if (created.length === 0) throw err;

          console.error("Rescuer portal: adding a group of cats failed part way:", err);
          throw new PortalError(
            `${created.map((cat) => cat.name).join(", ")} ${created.length === 1 ? "was" : "were"} added, but the group could not be finished. Contact IBKT before adding them again.`,
            502,
          );
        }

        return { cats: created.map((cat) => ({ id: cat.id, name: cat.name })) };
      },
      "rescuer portal request",
    ),
  );

  // Form B (docs/cat-form.md): the cat's answers for the form.
  app.get("/api/rescuer-portal/cats/:id", ...guard, (req, res) =>
    handle(
      res,
      async () => {
        const cat = await ownCat(req, req.params.id);

        return {
          id: cat.id,
          name: cat.name,
          catCode: cat.catCode || null,
          status: cat.status,
          // The partner can change things until IBKT has picked the cat up.
          editable: cat.status === STATUS.INTAKE,
          values: profileValues(cat),
          files: Object.fromEntries(Object.values(FILE_RULES).map((rule) => [rule.field, cat[rule.field].map((file) => ({ name: file.name, assetId: String(file.assetId) }))])),
          missing: readinessProblems(cat).map((problem) => (problem.detail ? `${problem.label} (${problem.detail})` : problem.label)),
          confirmedBy: cat.formConfirmedBy || null,
          submittedAt: cat.formSubmittedAt || null,
          // The last link sent to a foster for this cat: sent, opened or saved.
          invitation: invitationSummary((await latestByCat([cat.id]))[cat.id]),
        };
      },
      "rescuer portal request",
    ),
  );

  // "Save draft": the answers go onto the cat's record at once, so the form can
  // be left and come back to. Only while the cat is Intake.
  app.post("/api/rescuer-portal/cats/:id", ...guard, (req, res) =>
    handle(
      res,
      async () => {
        const cat = await ownCat(req, req.params.id);

        if (cat.status !== STATUS.INTAKE) throw new PortalError("IBKT has started working on this cat, so the form is closed. Contact IBKT to change anything.", 409);

        const changes = await profileChanges(req.body, cat);

        if (Object.keys(changes).length > 0) await changeCat(actorOf(req), cat.id, changes);

        return { ok: true, saved: Object.keys(changes).length };
      },
      "rescuer portal request",
    ),
  );

  // "Submit": the partner confirms that the answers are accurate. The cat stays
  // Intake and can still be changed until IBKT picks it up. Mia gets a bell.
  app.post("/api/rescuer-portal/cats/:id/submit", ...guard, (req, res) =>
    handle(
      res,
      async () => {
        const cat = await ownCat(req, req.params.id);

        if (cat.status !== STATUS.INTAKE) throw new PortalError("IBKT has started working on this cat, so the form is closed.", 409);

        const confirmedBy = typeof req.body?.confirmedBy === "string" ? req.body.confirmedBy.replace(/\s+/g, " ").trim() : "";

        if (req.body?.confirm !== true) throw new PortalError("Tick that everything in the form is accurate.", 400);
        if (confirmedBy.length < 2 || confirmedBy.length > SHORT_TEXT) throw new PortalError("Type your name to confirm.", 400);

        await changeCat(actorOf(req), cat.id, { formConfirmedBy: confirmedBy, formSubmittedAt: new Date().toISOString().slice(0, 10) });

        const partner = `${req.user.firstName} ${req.user.lastName}`.trim() || "A Rescue Partner";

        notifySuperAdmins({
          type: NOTIFICATIONS_STATUS_OPTIONS.TYPE.CAT_FROM_PARTNER,
          message: `${partner} submitted the form for ${cat.name}`,
          actor: { id: String(req.user.sub), name: partner },
          target: { boardId: CATS.BOARD_ID, itemId: cat.id, name: cat.name },
          link: `/cats/${cat.id}`,
        });

        return { ok: true };
      },
      "rescuer portal request",
    ),
  );

  // Removes one file the partner added to their own cat, only while the cat is
  // Intake. Monday has no delete for a single file, so the column is set to the
  // files that remain (mondayFiles.js).
  app.delete("/api/rescuer-portal/cats/:id/files/:kind/:assetId", ...guard, (req, res) =>
    handle(
      res,
      async () => {
        const cat = await ownCat(req, req.params.id);
        const rule = Object.hasOwn(FILE_RULES, req.params.kind) ? FILE_RULES[req.params.kind] : undefined;

        if (!rule) throw new InputError("kind must be photos, videos, medicalDocuments or passportFile.");
        if (cat.status !== STATUS.INTAKE) throw new PortalError("IBKT has started working on this cat, so files can't be removed. Contact IBKT.", 409);

        const files = cat[rule.field];
        const removed = files.find((file) => String(file.assetId) === req.params.assetId);

        if (!removed) throw new PortalError("File not found.", 404);

        await setColumnFiles(CATS.BOARD_ID, cat.id, rule.column, files.filter((file) => file !== removed));
        clearCache([CATS.BOARD_ID]);
        await refreshFileCopy(cat.id, rule.column);

        const actor = actorOf(req);

        logActivity({
          actorId: actor.id,
          actorName: actor.name,
          boardId: CATS.BOARD_ID,
          boardName: "Cats",
          itemId: cat.id,
          itemName: cat.name,
          actionType: "Updated",
          description: `${actor.name} (rescuer) removed a file from ${rule.field} on ${cat.name}`,
          fieldChanged: rule.field,
          raw: { itemId: cat.id, fileName: removed.name },
        });

        return { ok: true };
      },
      "rescuer portal request",
    ),
  );

  // Body (multipart): kind = photos | videos | medicalDocuments | passportFile, file. Only
  // their own cats, only while the cat is still Intake, within the caps.
  app.post(
    "/api/rescuer-portal/cats/:id/files",
    ...guard,
    (req, res, next) =>
      upload.single("file")(req, res, (err) => {
        if (!err) return next();

        res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: err.code === "LIMIT_FILE_SIZE" ? "That file is too large." : "The upload failed." });
      }),
    (req, res) =>
      handle(
        res,
        async () => {
          const cat = await ownCat(req, req.params.id);

          return storeCatFile({ cat, kind: req.body?.kind, file: req.file, actor: actorOf(req), who: "rescuer" });
        },
        "rescuer portal request",
      ),
  );
}
