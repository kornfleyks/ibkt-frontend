import { basename, extname } from "node:path";
import { ACTIVE_APPLICATIONS } from "../../src/constants/boards/activeApplications.js";
import { FORM2, FORM2_QUESTIONS, REFEREE, REFEREE_QUESTIONS } from "../../src/constants/forms/applicationForm2.js";
import { publicFormErrors } from "../../src/constants/forms/publicForms.js";
import { clientKey } from "../clientAddress.js";
import { uploadProblem } from "../fileSignature.js";
import { isDatabaseEnabled } from "../database/db.js";
import { isDatabaseBoard } from "../database/switches.js";
import { logActivity } from "../activityLog.js";
import { getApplication, changeApplication } from "../applications.js";
import { uploadItemFile, listItemFiles } from "../itemFiles.js";
import { saveReferenceCheck } from "../referenceChecks/store.js";
import { findLink, markOpened, markUsed, releaseUsed, linksOf, claimFileSlot, releaseFileSlot } from "../applicantLinks/store.js";
import { cleanAnswers, submissionErrors, makeLimiter, tooMany } from "../publicForms/routes.js";
import { applyForm2 } from "./form2.js";
import { applyUaeForm2 } from "./uaeForm2.js";
import { UAE_FORM2, UAE_FORM2_QUESTIONS } from "../../src/constants/forms/uaeForm2.js";
import { VIDEO_MAX_BYTES, videoUpload, readHead, removeVideoTemp, purgeVideoTemp } from "./videoUpload.js";
import { LINK_ACTOR, FIRST_NAME, notifyApplication, isUae, isRenter } from "./common.js";
import { refereesOf } from "./referees.js";

// The pages an applicant or a referee opens from an emailed link (docs/application-flow.md). No sign-in: the
// code in the address is the credential (applicantLinks/store.js). A wrong, replaced or expired code gets the same
// 404, so a code cannot be tested. A link that was used says so (200 with used, or 409), which tells only the person
// holding the link, and a code cannot be guessed (32 random bytes).
//
//   GET|POST /api/public/home-video/:code    the home video upload, one video a request (multipart field "file"), up to 3
//   POST /api/public/home-video/:code/done   Send: closes the link
//   GET|POST /api/public/form2/:code         Form 2, the UK adoption details and references
//   GET|POST /api/public/reference/:code     one referee's reference

const A = ACTIVE_APPLICATIONS.COLUMNS;
const HOUR_MS = 60 * 60 * 1000;
const VIDEO_EXTENSIONS = ["mp4", "mov", "m4v", "webm"];
const MAX_VIDEOS_PER_LINK = 3;
// Across every video link of an application (a new link can be sent if one ran out).
const MAX_VIDEOS_PER_APPLICATION = 9;
const submitLimit = makeLimiter(10, HOUR_MS);
const videoLimit = makeLimiter(6, HOUR_MS);
const readLimit = makeLimiter(120, HOUR_MS);
let videosInFlight = 0;

const FORM2_FORM = { ...FORM2, questions: FORM2_QUESTIONS };
const UAE_FORM2_FORM = { ...UAE_FORM2, questions: UAE_FORM2_QUESTIONS };
const REFEREE_FORM = { ...REFEREE, questions: REFEREE_QUESTIONS };
const NOT_FOUND = { error: "This link does not work any more. Please ask IBKT to send you a new one." };

// The working link for `code` and its application, else null. Nothing says which part was wrong.
async function open(code, purpose) {
  const link = await findLink(code, purpose);

  if (!link) return null;

  const application = await getApplication(link.applicationId);

  return application ? { link, application } : null;
}

function guard(req, res, next) {
  if (!isDatabaseEnabled() || !isDatabaseBoard("applications")) return res.status(503).json({ error: "This page isn't open on this server yet." });

  const wait = readLimit(clientKey(req.ip));

  return wait ? tooMany(res, wait) : next();
}

function logLink(application, description, field) {
  logActivity({
    actorId: LINK_ACTOR.id,
    actorName: LINK_ACTOR.name,
    boardId: ACTIVE_APPLICATIONS.BOARD_ID,
    boardName: "Active Applications",
    itemId: String(application.id),
    itemName: application.name,
    actionType: "Updated",
    description,
    fieldChanged: field,
  });
}

// References Submitted becomes Yes once every referee that was emailed has answered.
async function updateReferencesSubmitted(application) {
  const links = (await linksOf(application.id)).filter((link) => link.purpose === "referee" && !link.revokedAt);
  const latestBySlot = new Map();

  for (const link of links) if (!latestBySlot.has(link.refereeSlot)) latestBySlot.set(link.refereeSlot, link);

  const waiting = [...latestBySlot.values()].filter((link) => !link.usedAt);

  if (latestBySlot.size > 0 && waiting.length === 0 && application.referencesSubmitted !== "Yes") {
    await changeApplication(LINK_ACTOR, application.id, { referencesSubmitted: "Yes" });
  }

  return waiting.length;
}

// One video of the home video link. Up to MAX_VIDEOS_PER_LINK videos go on one link, each as its own upload, and the link
// stays open until the applicant presses Send (finishVideos). Client decision of 9 Dec 2026.
async function saveVideo(req) {
  const found = await open(req.params.code, "video");

  if (!found) return { status: 404, body: NOT_FOUND };

  const { link, application } = found;

  if (link.usedAt) return { status: 409, body: { error: "Thank you, we already have your videos." } };
  if (!req.file) return { status: 400, body: { error: "Choose a video to upload." } };

  const name = basename(String(req.file.originalname ?? "")).replace(/[^\w .()-]/g, "_").slice(0, 120);
  const extension = extname(name).slice(1).toLowerCase();

  if (!VIDEO_EXTENSIONS.includes(extension)) return { status: 400, body: { error: `Please send a video file (${VIDEO_EXTENSIONS.join(", ")}).` } };

  // The video is on disk: only its first bytes are read for the content check.
  const problem = uploadProblem(await readHead(req.file), extension);

  if (problem) return { status: 400, body: { error: problem } };

  // A place on the link is claimed first, so two uploads at once cannot go over the limit.
  const received = await claimFileSlot(link.id, MAX_VIDEOS_PER_LINK);

  if (received === null) return { status: 409, body: { error: `We already have ${MAX_VIDEOS_PER_LINK} videos on this link. Press Send to finish.` } };

  try {
    const column = { table: "applications", boardId: ACTIVE_APPLICATIONS.BOARD_ID, columnId: A.VIDEO };

    if ((await listItemFiles(column, application.id)).length >= MAX_VIDEOS_PER_APPLICATION) {
      await releaseFileSlot(link.id);
      return { status: 409, body: { error: "We already have several videos for you. Please contact IBKT if you want to add another." } };
    }

    await uploadItemFile(column, application.id, {
      file: { ...req.file, originalname: name },
      note: "Sent by the applicant through the video link",
      uploader: { id: null, name: application.name, role: "Applicant link" },
    });
  } catch (err) {
    // The place is given back, so the applicant can try again with the same link.
    await releaseFileSlot(link.id).catch(() => {});
    throw err;
  }

  logLink(application, `${application.name} uploaded the home video "${name}" through the video link`, "Video");

  return { status: 200, body: { ok: true, received, max: MAX_VIDEOS_PER_LINK } };
}

// Send: the applicant has sent every video. The link closes, Video Submitted becomes Yes and the team gets one bell.
async function finishVideos(req) {
  const found = await open(req.params.code, "video");

  if (!found) return { status: 404, body: NOT_FOUND };

  const { link, application } = found;

  if (link.usedAt) return { status: 409, body: { error: "Thank you, we already have your videos." } };
  if (link.filesReceived < 1) return { status: 400, body: { error: "Upload at least one video first." } };
  if (!(await markUsed(link.id))) return { status: 409, body: { error: "Thank you, we already have your videos." } };

  try {
    await changeApplication(LINK_ACTOR, application.id, { videoSubmitted: "Yes" });
  } catch (err) {
    console.error(`Home video: application ${application.id} has the videos, but Video Submitted wasn't set.`, err.message);
  }

  const count = link.filesReceived;

  logLink(application, `${application.name} sent ${count} home video${count === 1 ? "" : "s"} through the video link`, "Video");
  notifyApplication({ application, message: `${application.name} sent ${count === 1 ? "the home video" : `${count} home videos`}.` });

  return { status: 200, body: { ok: true } };
}

async function saveForm2(req) {
  const found = await open(req.params.code, "form2");

  if (!found) return { status: 404, body: NOT_FOUND };

  const { link, application } = found;

  if (link.usedAt) return { status: 409, body: { error: "Thank you, we already have your details." } };

  // The version comes from the application's country, never from the request.
  const uae = isUae(application);
  const form = uae ? UAE_FORM2_FORM : FORM2_FORM;
  // Whether the applicant rents comes from the first form, never from the request: it decides if the landlord's permission is asked.
  const answers = { ...cleanAnswers(form, req.body?.answers), isRenter: !uae && (await isRenter(application)) };
  const errors = await submissionErrors(form, { ...answers, ownEmail: application.email });

  // submissionErrors runs the form's own rules; the cross-answer rules need the applicant's own email.
  Object.assign(errors, publicFormErrors(form, { ...answers, ownEmail: application.email }));

  if (Object.keys(errors).length > 0) return { status: 400, body: { error: "Please check the highlighted answers.", fields: errors } };

  if (!(await markUsed(link.id))) return { status: 409, body: { error: "Thank you, we already have your details." } };

  try {
    const result = uae ? await applyUaeForm2({ application, answers }) : await applyForm2({ application, answers });

    return { status: 200, body: { ok: true, referees: result.referees } };
  } catch (err) {
    await releaseUsed(link.id).catch(() => {});
    throw err;
  }
}

async function saveReference(req) {
  const found = await open(req.params.code, "referee");

  if (!found) return { status: 404, body: NOT_FOUND };

  const { link, application } = found;

  if (link.usedAt) return { status: 409, body: { error: "Thank you, we already have your reference." } };

  const answers = cleanAnswers(REFEREE_FORM, req.body?.answers);
  const errors = publicFormErrors(REFEREE_FORM, answers);

  if (Object.keys(errors).length > 0) return { status: 400, body: { error: "Please check the highlighted answers.", fields: errors } };

  if (!(await markUsed(link.id))) return { status: 409, body: { error: "Thank you, we already have your reference." } };

  const referee = refereesOf(application).find((item) => item.slot === link.refereeSlot);
  const list = REFEREE_QUESTIONS.filter((question) => !["note", "confirm"].includes(question.type) && answers[question.key])
    .map((question) => ({
      qid: question.key,
      question: question.label,
      answer: question.type === "phone" ? `${answers[question.key].number}` : String(answers[question.key]),
    }))
    .filter((entry) => entry.answer.trim());

  try {
    await saveReferenceCheck({
      submissionId: `link-${link.id}`,
      applicationId: application.id,
      refereeSlot: link.refereeSlot,
      referee: { name: link.recipientName ?? referee?.name ?? "", email: link.email ?? referee?.email ?? "", phone: answers.refereePhone?.number ?? referee?.phone ?? "" },
      candidateName: application.name,
      criminalHistory: answers.criminalHistory ?? "",
      answers: list,
      signatureUrl: "",
      signedOn: new Date().toISOString().slice(0, 10),
      submittedAt: new Date().toISOString(),
    });
  } catch (err) {
    await releaseUsed(link.id).catch(() => {});
    throw err;
  }

  try {
    const stillWaiting = await updateReferencesSubmitted(application);

    logLink(application, `${link.recipientName || "A referee"} sent a reference for ${application.name}`, "Reference");
    notifyApplication({
      application,
      message: `${link.recipientName || "A referee"} sent a reference for ${application.name}${stillWaiting ? `. ${stillWaiting} still to come.` : ". All references are in."}`.slice(0, 255),
    });
  } catch (err) {
    console.error(`Reference: application ${application.id} has the reference, but its status wasn't updated.`, err.message);
  }

  return { status: 200, body: { ok: true } };
}

function respond(res, work) {
  work.then(({ status, body }) => res.status(status).json(body)).catch((err) => {
    console.error("Applicant link:", err);
    res.status(500).json({ error: "We could not save that. Please try again." });
  });
}

// The answer of a page's GET: what it shows before it asks anything, or the same 404 for any bad code.
function describe(purpose, show) {
  return async (req, res) => {
    try {
      const found = await open(req.params.code, purpose);

      if (!found) return res.status(404).json(NOT_FOUND);

      markOpened(found.link.id).catch(() => {});
      res.json({ used: Boolean(found.link.usedAt), ...(await show(found)) });
    } catch (err) {
      console.error("Applicant link:", err);
      res.status(404).json(NOT_FOUND);
    }
  };
}

export function registerApplicantPublicRoutes(app) {
  // A video left on disk by a crash or a dropped connection is removed when the server starts.
  purgeVideoTemp(0);

  app.get("/api/public/form2/:code", guard, describe("form2", async ({ application }) => ({ name: application.name, email: application.email, version: isUae(application) ? "uae" : "uk", renter: !isUae(application) && (await isRenter(application)) })));
  app.get("/api/public/home-video/:code", guard, describe("video", ({ application, link }) => ({ firstName: FIRST_NAME(application.name), maxMb: VIDEO_MAX_BYTES / (1024 * 1024), maxVideos: MAX_VIDEOS_PER_LINK, received: link.filesReceived })));
  app.post("/api/public/home-video/:code/done", guard, (req, res) => respond(res, finishVideos(req)));
  app.get("/api/public/reference/:code", guard, describe("referee", ({ application, link }) => ({ applicantName: application.name, refereeName: link.recipientName ?? "" })));

  app.post("/api/public/form2/:code", guard, (req, res) => {
    if (req.body?.website) return res.json({ ok: true });

    const wait = submitLimit(clientKey(req.ip));

    return wait ? tooMany(res, wait) : respond(res, saveForm2(req));
  });

  app.post("/api/public/reference/:code", guard, (req, res) => {
    if (req.body?.website) return res.json({ ok: true });

    const wait = submitLimit(clientKey(req.ip));

    return wait ? tooMany(res, wait) : respond(res, saveReference(req));
  });

  app.post("/api/public/home-video/:code", guard, async (req, res) => {
    const wait = videoLimit(clientKey(req.ip));

    if (wait) return tooMany(res, wait);

    // A bad or used link is refused before the video is received, so nobody sends 250 MB to a dead link.
    try {
      const found = await open(req.params.code, "video");

      if (!found) return res.status(404).json(NOT_FOUND);
      if (found.link.usedAt) return res.status(409).json({ error: "Thank you, we already have your videos." });
      if (found.link.filesReceived >= MAX_VIDEOS_PER_LINK) return res.status(409).json({ error: `We already have ${MAX_VIDEOS_PER_LINK} videos on this link. Press Send to finish.` });
    } catch (err) {
      console.error("Applicant link:", err);
      return res.status(404).json(NOT_FOUND);
    }

    // Only a few videos at a time, so the server's disk and its connection to Monday are not swamped.
    if (videosInFlight >= 2) return res.status(503).json({ error: "We are busy receiving videos. Please try again in a few minutes." });

    purgeVideoTemp();
    videosInFlight += 1;

    videoUpload.single("file")(req, res, (err) => {
      if (err) {
        videosInFlight -= 1;
        removeVideoTemp(req.file);

        const message = err.code === "LIMIT_FILE_SIZE" ? `A video can be at most ${VIDEO_MAX_BYTES / (1024 * 1024)} MB. A shorter clip, or the video in a lower quality, will fit.` : "The video could not be read.";

        return res.status(400).json({ error: message });
      }

      // The temporary file is deleted when the work ends, whether Monday took the video or not.
      respond(
        res,
        saveVideo(req).finally(async () => {
          videosInFlight -= 1;
          await removeVideoTemp(req.file);
        }),
      );
    });
  });
}
