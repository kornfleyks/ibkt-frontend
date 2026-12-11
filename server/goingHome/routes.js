import { ROLES } from "../../src/constants/roles.js";
import { LIST_QUESTIONS, LIST_STATUS, missingListAnswers } from "../../src/constants/goingHome.js";
import { StoreError } from "../database/boardStore.js";
import { isDatabaseEnabled } from "../database/db.js";
import { isDatabaseBoard } from "../database/switches.js";
import { actorOf } from "../database/boardRecords.js";
import { answer } from "../httpAnswer.js";
import { getApplication } from "../applications.js";
import { requireApplicationAccess } from "../applicationAccess.js";
import { handle, ownCat, onlyInDatabase as portalOnlyInDatabase } from "../rescuerPortal/routes.js";
import { partnerOf } from "../catForm/partner.js";
import { createLink, findLink, markOpened } from "../applicantLinks/store.js";
import { makeLimiter, tooMany } from "../publicForms/routes.js";
import { clientKey } from "../clientAddress.js";
import { sendApplicantEmail } from "../mail/applicantEmails.js";
import { sendChecklistEmail, sendFosterListEmail, sendListDoneEmail } from "../mail/goingHomeEmails.js";
import { appLink } from "../mail/rescuerEmails.js";
import { emailActor, FIRST_NAME, notifyApplication } from "../applicantFlow/common.js";
import { goingHomeContext, viewOf, summaryOf } from "./context.js";
import { missingItems } from "./checklist.js";
import * as store from "./store.js";

// The going-home side of an adoption (client brief, 30 Nov 2026, section 4; docs/going-home.md):
//
//   Rescue Partner (their own cats):
//     GET  /api/rescuer-portal/cats/:id/going-home             the checklist, the crate training and the list
//     POST /api/rescuer-portal/cats/:id/going-home/crate       { note? } crate training has started
//     POST /api/rescuer-portal/cats/:id/going-home/list        { answers } the rescuer's own edits of the list
//     POST /api/rescuer-portal/cats/:id/going-home/send-to-foster  { name, email } the foster gets a link
//     POST /api/rescuer-portal/cats/:id/going-home/confirm     the rescuer confirms the list
//   The foster (no sign-in, the code in the address is the credential):
//     GET|POST /api/public/going-home/:code
//   Staff (Admins and the application's Case Owner):
//     GET  /api/applications/:id/going-home                    each cat's checklist and list
//     POST /api/applications/:id/going-home/:catId/list        { answers } IBKT's check and edits
//     POST /api/applications/:id/going-home/:catId/send        { message? } sends the list to the adopter
//     POST /api/applications/:id/going-home/:catId/remind      reminds the rescuer now
//
// The list goes: the foster fills it in, the rescuer checks and confirms, IBKT checks and sends it to the adopter as a
// shopping list. It can be changed until it is sent. Nothing here sends the microchip number or the adopter's details to
// the rescuer or the foster.

const HOUR_MS = 60 * 60 * 1000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NOTE_MAX = 500;
const fosterLimit = makeLimiter(10, HOUR_MS);
const readLimit = makeLimiter(120, HOUR_MS);
const submitLimit = makeLimiter(20, HOUR_MS);
const remindedAt = new Map();

const bad = (message, status = 400) => new StoreError(message, status);

async function approvedContext(catId) {
  const context = await goingHomeContext(catId);

  if (!context?.approved) throw bad("This adoption is not confirmed yet.", 404);

  return context;
}

function assertListOpen(row) {
  if (row.listStatus === LIST_STATUS.SENT) throw bad("The list was already sent to the adopter.", 409);
}

// ---- the Rescue Partner

async function rescuerView(req) {
  const cat = await ownCat(req, req.params.id);

  return viewOf(await approvedContext(cat.id));
}

async function setCrate(req) {
  const cat = await ownCat(req, req.params.id);
  const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, NOTE_MAX) : "";

  await approvedContext(cat.id);
  await store.startCrate(cat.id, note || null);

  return viewOf(await approvedContext(cat.id));
}

async function saveRescuerList(req) {
  const cat = await ownCat(req, req.params.id);
  const context = await approvedContext(cat.id);

  assertListOpen(context.row);
  await store.saveAnswers(cat.id, store.cleanListAnswers(req.body?.answers));

  return viewOf(await approvedContext(cat.id));
}

async function sendToFoster(req) {
  const cat = await ownCat(req, req.params.id);
  const context = await approvedContext(cat.id);
  const name = typeof req.body?.name === "string" ? req.body.name.trim().slice(0, 80) : "";
  const email = typeof req.body?.email === "string" ? req.body.email.trim().slice(0, 200) : "";

  if (name.length < 2) throw bad("Enter the foster's name.");
  if (!EMAIL_PATTERN.test(email)) throw bad("Enter a valid email address for the foster.");
  if (context.row.listStatus === LIST_STATUS.RESCUER_CONFIRMED || context.row.listStatus === LIST_STATUS.SENT) throw bad("The list is already confirmed. IBKT can still change it.", 409);
  if (fosterLimit(String(req.user.sub))) throw bad("You have sent a lot of emails in the last hour. Please try again later.", 429);

  const partner = await partnerOf(cat.rescuerId);
  const actor = actorOf(req);
  const link = await createLink({ purpose: "goinghome", applicationId: context.application.id, catId: cat.id, email, recipientName: name, by: actor });
  let url;

  try {
    url = appLink(`/going-home/${encodeURIComponent(link.code)}`);
  } catch (err) {
    throw bad(err.message, 500);
  }

  const result = await sendFosterListEmail({ cat, fosterName: name, email, partnerName: partner?.firstName ?? "Your Rescue Partner", url, actor });

  if (result.status !== "sent") throw bad(result.status === "failed" ? `The email could not be sent: ${result.error}` : "Email isn't set up on this server, so nothing was sent.");

  await store.markWithFoster(cat.id, { name, email });

  return viewOf(await approvedContext(cat.id));
}

async function confirmList(req) {
  const cat = await ownCat(req, req.params.id);
  const context = await approvedContext(cat.id);

  assertListOpen(context.row);

  const missing = missingListAnswers(context.row.answers);

  if (missing.length > 0) throw bad(`Answer these first: ${missing.map((item) => item.label).join(", ")}.`);

  await store.confirmByRescuer(cat.id, String(req.user.sub));
  notifyApplication({ application: context.application, message: `The going-home list for ${cat.name} is ready for IBKT to check.`.slice(0, 255) });

  return viewOf(await approvedContext(cat.id));
}

// ---- the foster

async function openFosterLink(code) {
  const link = await findLink(code, "goinghome");

  if (!link?.catId) return null;

  const context = await goingHomeContext(link.catId);

  return context?.approved ? { link, context } : null;
}

const FOSTER_NOT_FOUND = { error: "This link does not work any more. Please ask your Rescue Partner or IBKT to send you a new one." };

async function fosterSubmit(req) {
  const found = await openFosterLink(req.params.code);

  if (!found) return { status: 404, body: FOSTER_NOT_FOUND };

  const { context } = found;

  if ([LIST_STATUS.RESCUER_CONFIRMED, LIST_STATUS.SENT].includes(context.row.listStatus)) return { status: 409, body: { error: "Thank you, the list is already with IBKT." } };

  const answers = store.cleanListAnswers(req.body?.answers);
  const missing = missingListAnswers(answers);

  if (missing.length > 0) return { status: 400, body: { error: "Please check the highlighted answers.", fields: Object.fromEntries(missing.map((item) => [item.key, "This field is required."])) } };

  if (!(await store.markFosterDone(context.cat.id, answers))) return { status: 409, body: { error: "Thank you, the list is already with IBKT." } };

  const partner = await partnerOf(context.cat.rescuerId);

  if (partner) sendListDoneEmail({ cat: context.cat, partner, fosterName: found.link.recipientName ?? "" }).catch((err) => console.error("Going home: the list-done email failed.", err));

  return { status: 200, body: { ok: true } };
}

// ---- staff

async function staffView(applicationId) {
  const application = await getApplication(applicationId);

  if (!application) return null;

  const cats = await Promise.all((application.linkedCatIds ?? []).map((catId) => goingHomeContext(catId)));

  return { approved: cats.some((context) => context?.approved), cats: cats.filter((context) => context?.approved).map(viewOf) };
}

async function staffContext(applicationId, catId) {
  const application = await getApplication(applicationId);

  if (!application || !(application.linkedCatIds ?? []).map(String).includes(String(catId))) throw bad("That cat is not on this application.", 404);

  return approvedContext(catId);
}

async function staffSaveList(req) {
  const context = await staffContext(req.params.id, req.params.catId);

  assertListOpen(context.row);
  await store.saveAnswers(context.cat.id, store.cleanListAnswers(req.body?.answers));

  return staffView(req.params.id);
}

async function staffSend(req) {
  const context = await staffContext(req.params.id, req.params.catId);
  const message = typeof req.body?.message === "string" ? req.body.message.trim().slice(0, 3000) : "";

  if (context.row.listStatus === LIST_STATUS.SENT) throw bad("The list was already sent to the adopter.", 409);
  if (context.row.listStatus !== LIST_STATUS.RESCUER_CONFIRMED) throw bad("The Rescue Partner has not confirmed the list yet.", 409);
  if (!context.application.email) throw bad("This application has no email address.");

  const missing = missingListAnswers(context.row.answers);

  if (missing.length > 0) throw bad(`Answer these first: ${missing.map((item) => item.label).join(", ")}.`);

  // Claimed first, so two clicks send it once; given back when the email did not go.
  if (!(await store.markSent(context.cat.id, String(req.user.sub)))) throw bad("The list was already sent to the adopter.", 409);

  const items = LIST_QUESTIONS.filter((question) => context.row.answers[question.key]).map((question) => ({ label: question.label, value: context.row.answers[question.key] }));
  const result = await sendApplicantEmail({
    template: "goingHome",
    applicationId: context.application.id,
    to: context.application.email,
    fields: { first: FIRST_NAME(context.application.name), cat: context.cat.name, items, message },
    actor: emailActor(req.user),
  });

  if (result.status !== "sent") {
    await store.releaseSent(context.cat.id);
    throw bad(result.status === "failed" ? `The email could not be sent: ${result.error}` : result.error || "Email isn't set up on this server, so nothing was sent.");
  }

  return staffView(req.params.id);
}

async function staffRemind(req) {
  const context = await staffContext(req.params.id, req.params.catId);
  const key = String(context.cat.id);

  if (Date.now() - (remindedAt.get(key) ?? 0) < HOUR_MS) throw bad("The Rescue Partner was reminded in the last hour.", 429);

  const missing = missingItems(context.items);

  if (missing.length === 0) throw bad("Nothing is missing.", 409);

  const partner = await partnerOf(context.cat.rescuerId);

  if (!partner) throw bad("This cat's Rescue Partner has no login to email.");

  // The first email to the partner is the checklist itself, not a reminder (client test of 9 Dec 2026). The claim stops
  // the timed check from sending it a second time.
  const first = !context.row.firstNoticeAt && (await store.recordFirstNotice(context.cat.id));
  const result = await sendChecklistEmail({ kind: first ? "notice" : "reminder", cat: context.cat, partner, flightDate: context.travel?.travelDate, dueDate: context.dueDate, missing, actor: actorOf(req) });

  if (result.status !== "sent") {
    if (first) await store.releaseFirstNotice(context.cat.id);
    throw bad(result.status === "failed" ? `The email could not be sent: ${result.error}` : "Email isn't set up on this server, so nothing was sent.");
  }

  remindedAt.set(key, Date.now());
  if (!first) await store.recordManualReminder(context.cat.id);

  return staffView(req.params.id);
}

// ---- registration

export function registerGoingHomeRoutes(app, { requireAuth, requireAnyAuth }) {
  const onlyRescuer = (req, res, next) => (req.user?.role === ROLES.RESCUER ? next() : res.status(403).json({ error: "Only rescuers can use this." }));
  const guard = [requireAnyAuth, onlyRescuer, portalOnlyInDatabase];
  const base = "/api/rescuer-portal/cats/:id/going-home";

  app.get(base, ...guard, (req, res) => handle(res, () => rescuerView(req), "going home"));
  app.post(`${base}/crate`, ...guard, (req, res) => handle(res, () => setCrate(req), "going home"));
  app.post(`${base}/list`, ...guard, (req, res) => handle(res, () => saveRescuerList(req), "going home"));
  app.post(`${base}/send-to-foster`, ...guard, (req, res) => handle(res, () => sendToFoster(req), "going home"));
  app.post(`${base}/confirm`, ...guard, (req, res) => handle(res, () => confirmList(req), "going home"));

  // The foster's page: the same 404 for any code that does not work.
  const publicGuard = (req, res, next) => {
    if (!isDatabaseEnabled() || !isDatabaseBoard("cats")) return res.status(503).json({ error: "This page isn't open on this server yet." });

    const wait = readLimit(clientKey(req.ip));

    return wait ? tooMany(res, wait) : next();
  };

  app.get("/api/public/going-home/:code", publicGuard, async (req, res) => {
    try {
      const found = await openFosterLink(req.params.code);

      if (!found) return res.status(404).json(FOSTER_NOT_FOUND);

      markOpened(found.link.id).catch(() => {});

      const { context, link } = found;

      res.json({
        catName: context.cat.name,
        fosterName: link.recipientName ?? "",
        answers: context.row.answers,
        locked: [LIST_STATUS.RESCUER_CONFIRMED, LIST_STATUS.SENT].includes(context.row.listStatus),
      });
    } catch (err) {
      console.error("Going home: the foster page failed.", err);
      res.status(404).json(FOSTER_NOT_FOUND);
    }
  });

  app.post("/api/public/going-home/:code", publicGuard, (req, res) => {
    if (req.body?.website) return res.json({ ok: true });

    const wait = submitLimit(clientKey(req.ip));

    if (wait) return tooMany(res, wait);

    fosterSubmit(req)
      .then(({ status, body }) => res.status(status).json(body))
      .catch((err) => {
        console.error("Going home: the foster's list failed.", err);
        res.status(500).json({ error: "We could not save that. Please try again." });
      });
  });

  const allowed = requireApplicationAccess("going-home list");
  const staff = "/api/applications/:id/going-home";
  const onlyInDatabase = (req, res, next) => (isDatabaseBoard("applications") && isDatabaseBoard("cats") ? next() : res.status(409).json({ error: "Applications and cats are still kept on Monday on this server." }));
  const run = (work) => (req, res) => answer(res, (async () => work(req))(), "going-home list");

  app.get(staff, requireAuth, onlyInDatabase, allowed, run((req) => staffView(req.params.id)));
  app.post(`${staff}/:catId/list`, requireAuth, onlyInDatabase, allowed, run(staffSaveList));
  app.post(`${staff}/:catId/send`, requireAuth, onlyInDatabase, allowed, run(staffSend));
  app.post(`${staff}/:catId/remind`, requireAuth, onlyInDatabase, allowed, run(staffRemind));
}

export { summaryOf };
