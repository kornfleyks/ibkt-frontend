import crypto from "node:crypto";
import { StoreError } from "../database/boardStore.js";
import { isDatabaseEnabled } from "../database/db.js";
import { isDatabaseBoard } from "../database/switches.js";
import { actorOf } from "../database/boardRecords.js";
import { answer } from "../httpAnswer.js";
import { getApplication, changeApplication } from "../applications.js";
import { requireApplicationAccess } from "../applicationAccess.js";
import { createLink, findLink, markOpened, markUsed } from "../applicantLinks/store.js";
import { makeLimiter, tooMany } from "../publicForms/routes.js";
import { clientKey } from "../clientAddress.js";
import { sendApplicantEmail } from "../mail/applicantEmails.js";
import { emailActor, FIRST_NAME, LINK_ACTOR, notifyApplication } from "../applicantFlow/common.js";
import { storeContractFile } from "../contracts.js";
import { LAWS } from "./terms.js";
import { cleanFee, cleanLaw, contractCats, contractContent, contractPdf, contractProblems, suggestedLaw } from "./build.js";
import * as store from "./store.js";
import { contractAttachments, documentsState } from "./catDocuments.js";

// The adoption contract of an application (client brief, 30 Nov 2026, row 4.1; docs/contracts.md).
//
//   Staff (Admins and the application's Case Owner):
//     GET  /api/applications/:id/adoption-contract           where the contract is, and what a new one would need
//     POST /api/applications/:id/adoption-contract/preview   { kind, law, fee } the PDF to check, nothing is saved or sent
//     POST /api/applications/:id/adoption-contract/draft     { law, fee, message? } makes the draft and emails it the same day
//     POST /api/applications/:id/adoption-contract/final     { law?, fee?, message? } makes the final contract and emails the link to sign it
//   The adopter (no sign-in, the code in the address is the credential):
//     GET|POST /api/public/contract/:code                    reads the final contract / signs it
//
// The draft is only to read. The final contract is signed in Oriel: the adopter types their name and agrees, Oriel keeps the
// signed PDF on the application (Signed Contract Received = Yes) and emails them a copy. The fee is typed when the
// contract is made and kept on the application's Adoption Fee.

const HOUR_MS = 60 * 60 * 1000;
const MESSAGE_MAX = 1500;
const readLimit = makeLimiter(120, HOUR_MS);
const signLimit = makeLimiter(20, HOUR_MS);
const bad = (message, status = 400) => new StoreError(message, status);
const sha256 = (buffer) => crypto.createHash("sha256").update(buffer).digest("hex");
const iso = (value) => (value ? new Date(value).toISOString() : null);

const message = (value) => (typeof value === "string" ? value.trim().slice(0, MESSAGE_MAX) : "");
const catNames = (cats) => cats.map((cat) => cat.name).join(" and ");
const pdfFile = (buffer, name) => ({ buffer, mimetype: "application/pdf", originalname: name, size: buffer.length });
const fileName = (kind, application) => `${kind === "signed" ? "Signed" : kind === "final" ? "Final" : "Draft"}-adoption-contract-${String(application.name ?? "adopter").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40)}.pdf`;

const stepOf = (row) =>
  row
    ? { createdAt: row.createdAt, createdByName: row.createdByName, sentTo: row.sentTo, sentAt: row.sentAt, law: row.law, lawLabel: LAWS[row.law]?.label ?? row.law, fee: row.fee, signedAt: row.signedAt, signedName: row.signedName }
    : null;

// ---- staff

const skippedWarning = (skipped) => (skipped.length ? `These cat documents could not be attached and were not sent: ${skipped.join(", ")}. Send them to the adopter separately.` : null);
const joinWarnings = (...warnings) => warnings.filter(Boolean).join(" ") || null;

async function loadApplication(id) {
  const application = await getApplication(id);

  if (!application) throw bad("Application not found.", 404);

  return application;
}

async function stateOf(applicationId) {
  const application = await loadApplication(applicationId);
  const draft = await store.currentContract(applicationId, "draft");
  const final = await store.currentContract(applicationId, "final");
  let cats = [];
  let catProblem = null;

  try {
    cats = await contractCats(application);
  } catch (err) {
    catProblem = err.message;
  }

  const problems = [...(catProblem ? [catProblem] : []), ...contractProblems(application)];

  return {
    problems: [...new Set(problems)],
    cats: cats.map((cat) => ({ id: String(cat.id), name: cat.name })),
    // The cat documents each email attaches, so staff see before sending which cat has none (catDocuments.js).
    documents: { draft: documentsState(cats, "draft"), final: documentsState(cats, "final") },
    laws: Object.entries(LAWS).map(([key, value]) => ({ key, label: value.label })),
    suggestedLaw: suggestedLaw(application),
    fee: application.adoptionFee || final?.fee || draft?.fee || "",
    draft: stepOf(draft),
    final: stepOf(final?.sentAt ? final : null),
    signed: final?.signedAt ? { signedAt: final.signedAt, signedName: final.signedName } : null,
    // Where the fee stands, from the application's Payments tab, and how many times staff were told it is still pending.
    payment: { status: application.paymentStatus || "", date: application.paymentDate || null, staffNotices: final?.signedAt ? final.paymentNotices : 0 },
  };
}

// The record, the law and the fee, checked: { application, cats, law, fee }.
async function inputsOf(applicationId, body, { law = null, fee = null } = {}) {
  const application = await loadApplication(applicationId);
  const cats = await contractCats(application);
  const problems = contractProblems(application, { cats });

  if (problems.length > 0) throw bad(problems[0], 409);

  return { application, cats, law: cleanLaw(body?.law ?? law), fee: cleanFee(body?.fee ?? fee) };
}

async function preview(req) {
  const { application, cats, law, fee } = await inputsOf(req.params.id, req.body);
  const kind = req.body?.kind === "final" ? "final" : "draft";
  const content = contractContent({ application, cats, law, fee, draft: kind === "draft" });
  const actor = emailActor(req.user);
  const pdf = contractPdf({ kind, content, law, adopterName: application.name, ibktSignedBy: actor.name, ibktSignedAt: new Date() });

  return { filename: fileName(kind, application), pdfBase64: pdf.toString("base64") };
}

// Saves the PDF on the application (the Contracts tab) and, with it, the status of the step. A failure here is told, not thrown:
// the email is already sent.
async function keepFile({ application, buffer, kind, typeKey, row, req }) {
  try {
    const actor = actorOf(req);
    const { contract } = await storeContractFile({
      applicationId: application.id,
      file: pdfFile(buffer, fileName(kind, application)),
      documentTypeKey: typeKey,
      actor,
      uploader: { id: String(req.user.sub), name: actor.name, role: req.user.role },
    });

    await store.setAsset(row.id, contract.assetId);

    return null;
  } catch (err) {
    console.error("Contract: couldn't keep the PDF on the application.", err.message);

    return "The email was sent, but the PDF could not be saved on the Contracts tab. Upload it there by hand.";
  }
}

// The payment fields follow the final contract, as the Jotform import did: GBP and Pending, only where they are empty, so a
// payment that was already marked Paid or Refunded is never changed. Never throws: the email is already sent.
async function markPaymentPending(req, application) {
  const changes = {};

  if (!application.paymentRequired) changes.paymentRequired = "GBP";
  if (!application.paymentStatus) changes.paymentStatus = "Pending";
  if (Object.keys(changes).length === 0) return;

  try {
    await changeApplication(actorOf(req), application.id, changes);
  } catch (err) {
    console.error("Contract: couldn't set the payment fields.", err.message);
  }
}

async function saveFee(req, application, fee) {
  if (String(application.adoptionFee ?? "") === fee) return;

  try {
    await changeApplication(actorOf(req), application.id, { adoptionFee: fee });
  } catch (err) {
    console.error("Contract: couldn't save the adoption fee.", err.message);
  }
}

async function makeDraft(req) {
  const { application, cats, law, fee } = await inputsOf(req.params.id, req.body);
  const content = contractContent({ application, cats, law, fee, draft: true });
  const pdf = contractPdf({ kind: "draft", content, law, adopterName: application.name });
  const row = await store.insertContract({ applicationId: application.id, kind: "draft", law, fee, catIds: cats.map((cat) => cat.id), content, pdfHash: sha256(pdf), by: actorOf(req) });
  const documents = await contractAttachments(cats, "draft");
  const result = await sendApplicantEmail({
    template: "contractDraft",
    applicationId: application.id,
    to: application.email,
    fields: { first: FIRST_NAME(application.name), cats: catNames(cats), documents: documents.attachments.length ? "vet reports" : "", message: message(req.body?.message) },
    actor: emailActor(req.user),
    attachments: [{ filename: "Draft-adoption-contract.pdf", data: pdf, contentType: "application/pdf" }, ...documents.attachments],
  });

  if (result.status !== "sent") {
    await store.retire(row.id);
    throw bad(result.status === "failed" ? `The email could not be sent: ${result.error}` : result.error || "Email isn't set up on this server, so nothing was sent.");
  }

  await store.markSent(row.id, application.email);
  await saveFee(req, application, fee);

  const warning = joinWarnings(await keepFile({ application, buffer: pdf, kind: "draft", typeKey: "DRAFT", row, req }), skippedWarning(documents.skipped));

  return { ...(await stateOf(application.id)), warning };
}

async function makeFinal(req) {
  const draft = await store.currentContract(req.params.id, "draft");

  if (!draft?.sentAt) throw bad("Send the draft contract first.", 409);

  const existing = await store.currentContract(req.params.id, "final");

  if (existing?.signedAt) throw bad("The contract is already signed.", 409);

  const { application, cats, law, fee } = await inputsOf(req.params.id, req.body, { law: draft.law, fee: draft.fee });
  const content = contractContent({ application, cats, law, fee });
  const actor = emailActor(req.user);
  const signedAt = new Date();
  const pdf = contractPdf({ kind: "final", content, law, adopterName: application.name, ibktSignedBy: actor.name, ibktSignedAt: signedAt });
  const row = await store.insertContract({ applicationId: application.id, kind: "final", law, fee, catIds: cats.map((cat) => cat.id), content, pdfHash: sha256(pdf), by: actorOf(req) });
  const link = await createLink({ purpose: "contract", applicationId: application.id, email: application.email, recipientName: application.name, by: actorOf(req) });
  const documents = await contractAttachments(cats, "final");
  const result = await sendApplicantEmail({
    template: "contractFinal",
    applicationId: application.id,
    to: application.email,
    fields: { first: FIRST_NAME(application.name), cats: catNames(cats), code: link.code, documents: documents.attachments.length ? "passport pages" : "", message: message(req.body?.message) },
    actor,
    attachments: [{ filename: "Adoption-contract.pdf", data: pdf, contentType: "application/pdf" }, ...documents.attachments],
  });

  if (result.status !== "sent") {
    await store.retire(row.id);
    throw bad(result.status === "failed" ? `The email could not be sent: ${result.error}` : result.error || "Email isn't set up on this server, so nothing was sent.");
  }

  await store.markSent(row.id, application.email);
  await saveFee(req, application, fee);
  await markPaymentPending(req, application);

  const warning = joinWarnings(await keepFile({ application, buffer: pdf, kind: "final", typeKey: "FINAL", row, req }), skippedWarning(documents.skipped));

  return { ...(await stateOf(application.id)), warning };
}

// ---- the adopter

const NOT_FOUND = { error: "This link does not work any more. Please reply to the email you were sent and we will send you a new one." };

// The final contract a code opens: { link, application, row } or null. The same answer for any code that does not work.
async function openContractLink(code) {
  const link = await findLink(code, "contract");

  if (!link) return null;

  const application = await getApplication(link.applicationId);
  const row = application ? await store.currentContract(application.id, "final") : null;

  return row?.sentAt ? { link, application, row } : null;
}

const SIGNATURE = /^[\p{L}\p{M}][\p{L}\p{M} '.-]{1,78}[\p{L}\p{M}.]$/u;

async function sign(req) {
  const found = await openContractLink(req.params.code);

  if (!found) return { status: 404, body: NOT_FOUND };

  const { link, application, row } = found;

  if (row.signedAt) return { status: 409, body: { error: "This contract is already signed. Thank you." } };

  const signature = String(req.body?.signature ?? "").replace(/\s+/g, " ").trim();

  if (req.body?.agree !== true) return { status: 400, body: { error: "Please confirm that you have read and agree to the contract.", fields: { agree: "Tick the box to continue." } } };
  if (!SIGNATURE.test(signature)) return { status: 400, body: { error: "Please type your full name as your signature.", fields: { signature: "Type your full name." } } };

  const signed = await store.claimSigned(row.id, signature);

  if (!signed) return { status: 409, body: { error: "This contract is already signed. Thank you." } };

  const cats = await contractCats(application).catch(() => []);
  const pdf = contractPdf({ kind: "signed", content: row.content, law: row.law, adopterName: application.name, ibktSignedBy: row.createdByName, ibktSignedAt: row.createdAt, adopterSignedAt: signed.signedAt, adopterSignature: signature });

  try {
    const { contract } = await storeContractFile({
      applicationId: application.id,
      file: pdfFile(pdf, fileName("signed", application)),
      documentTypeKey: "SIGNED",
      note: `Signed online by ${signature}. SHA-256 of the final contract: ${row.pdfHash.slice(0, 16)}`,
      actor: LINK_ACTOR,
      uploader: { id: "", name: "Adopter (signed online)", role: "Adopter" },
    });

    await store.setSignedAsset(row.id, contract.assetId);
  } catch (err) {
    // Nothing is lost: the claim is given back so the adopter can sign again.
    console.error("Contract: couldn't keep the signed contract.", err.message);
    await store.releaseSigned(row.id);

    return { status: 502, body: { error: "We could not save your signature. Please try again in a moment." } };
  }

  await markUsed(link.id);
  notifyApplication({ application, message: `${application.name} signed the adoption contract.`.slice(0, 255) });
  sendApplicantEmail({
    template: "contractSigned",
    applicationId: application.id,
    to: application.email,
    fields: { first: FIRST_NAME(application.name), cats: cats.length ? catNames(cats) : "your cat" },
    attachments: [{ filename: "Signed-adoption-contract.pdf", data: pdf, contentType: "application/pdf" }],
  }).catch((err) => console.error("Contract: the signed copy email failed.", err));

  return { status: 200, body: { ok: true } };
}

// ---- registration

export function registerAdoptionContractRoutes(app, { requireAuth }) {
  const allowed = requireApplicationAccess("adoption contract");
  const base = "/api/applications/:id/adoption-contract";
  const onlyInDatabase = (req, res, next) =>
    isDatabaseEnabled() && isDatabaseBoard("applications") && isDatabaseBoard("cats") ? next() : res.status(409).json({ error: "Applications and cats are still kept on Monday on this server." });
  const run = (work) => (req, res) => answer(res, (async () => work(req))(), "adoption contract");

  app.get(base, requireAuth, onlyInDatabase, allowed, run((req) => stateOf(req.params.id)));
  app.post(`${base}/preview`, requireAuth, onlyInDatabase, allowed, run(preview));
  app.post(`${base}/draft`, requireAuth, onlyInDatabase, allowed, run(makeDraft));
  app.post(`${base}/final`, requireAuth, onlyInDatabase, allowed, run(makeFinal));

  const publicGuard = (req, res, next) => {
    if (!isDatabaseEnabled() || !isDatabaseBoard("applications")) return res.status(503).json({ error: "This page isn't open on this server yet." });

    const wait = readLimit(clientKey(req.ip));

    return wait ? tooMany(res, wait) : next();
  };

  app.get("/api/public/contract/:code", publicGuard, async (req, res) => {
    try {
      const found = await openContractLink(req.params.code);

      if (!found) return res.status(404).json(NOT_FOUND);

      markOpened(found.link.id).catch(() => {});

      res.json({
        adopterName: found.application.name,
        lawLabel: LAWS[found.row.law]?.label ?? "",
        title: found.row.content.title,
        blocks: found.row.content.blocks,
        signedBy: found.row.createdByName,
        signedOn: iso(found.row.createdAt),
        alreadySigned: Boolean(found.row.signedAt),
        signedAt: found.row.signedAt,
      });
    } catch (err) {
      console.error("Contract: the signing page failed.", err);
      res.status(404).json(NOT_FOUND);
    }
  });

  app.post("/api/public/contract/:code", publicGuard, (req, res) => {
    if (req.body?.website) return res.json({ ok: true });

    const wait = signLimit(clientKey(req.ip));

    if (wait) return tooMany(res, wait);

    sign(req)
      .then(({ status, body }) => res.status(status).json(body))
      .catch((err) => {
        console.error("Contract: signing failed.", err);
        res.status(500).json({ error: "We could not save that. Please try again." });
      });
  });
}
