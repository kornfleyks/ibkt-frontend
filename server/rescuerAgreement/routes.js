import { isDatabaseEnabled } from "../database/db.js";
import { actorOf } from "../database/boardRecords.js";
import { requireSuperAdmin, findUserByEmail } from "../auth.js";
import { handle, PortalError } from "../rescuerPortal/routes.js";
import { getSubmission, declineSubmission, recordDeclineEmail, insertInvitedSubmission } from "../wixRescuerForm/store.js";
import { sendRescuerAgreementEmail, sendRescuerSignedEmail, sendRescuerRequestDeclinedEmail, rescuerDeclineContent } from "../mail/rescuerAgreementEmails.js";
import { AGREEMENT, agreementFileHash, agreementLinkMs, signupLinkMs } from "./config.js";
import { issueAgreement, recordEmail, findOpenAgreement, signAgreement, reissueSignup, findOpenSignup, getSignupDraft, saveSignupDraft } from "./store.js";
import { notifySuperAdmins } from "../notifySuperAdmins.js";
import { NOTIFICATIONS_STATUS_OPTIONS } from "../../src/constants/statuses/notificationsStatuses.js";
import { cleanRescuerAnswers } from "../../src/constants/forms/rescuerApplicationForm.js";

// The Rescue Partner Agreement (docs/rescuer-agreement.md). After the call, Mia
// approves a Wix rescuer request in Oriel, and the person gets a link to the
// agreement. Signing it opens the Rescue Partner form (no password); Mia then
// approves the form (rescuerOnboarding/) and the partner gets a login.
//
// Super Admin only (Mia decides; the Rescuers page):
//   POST /api/wix-rescuer-submissions/:id/agreement    approves: makes the agreement link and emails it
//        (again for a request not signed yet: a new link, the old one stops working)
//   POST /api/wix-rescuer-submissions/:id/decline      declines a request that has no agreement yet, emails the person
//   POST /api/admin/rescuer-invitations                { firstName, lastName, email }: sends the agreement to an
//        existing partner who has no Wix request
//   each -> { ok, expiresAt, email: { status, error? } }
//
// Admin:
//   POST /api/wix-rescuer-submissions/:id/signup-link  a new link to the form, emailed, for a signed
//        agreement whose form link was not used
//
// Public (the code in the address is the only credential):
//   GET  /api/public/rescuer-agreements/:code          -> { firstName, version, date, file, goldStandardFile, summary, points, expiresAt }
//   POST /api/public/rescuer-agreements/:code/sign     { typedName, points: [ids] } -> { ok, signupCode }
//   GET  /api/public/rescuer-agreements/signup/:code   -> { firstName, lastName, email, phone, draft } of the form link
//   PUT  /api/public/rescuer-agreements/signup/:code/draft   { answers } -> { ok }, "Save draft" on the form
//
// How long the links work is set by RESCUER_AGREEMENT_LINK_DAYS and
// RESCUER_SIGNUP_LINK_DAYS (config.js). The sign-up link is used up by the
// application (rescuerOnboarding/routes.js).

const CODE_PATTERN = /^[A-Za-z0-9_-]{20,100}$/;
const GONE = "This link has expired or has already been used. Ask for a new one.";
const MAX_NAME = 255;
const MAX_DRAFT_CHARS = 30000;

function requireDatabase(req, res, next) {
  if (isDatabaseEnabled()) return next();

  res.status(503).json({ error: "The agreement isn't open on this server yet." });
}

function validCode(req, res, next) {
  if (CODE_PATTERN.test(String(req.params.code))) return next();

  res.status(404).json({ error: GONE });
}

// The request row of the :id, with an email, or throws.
async function requestOf(req) {
  if (!/^\d{1,18}$/.test(req.params.id)) throw new PortalError("Request not found.", 404);

  const row = await getSubmission(req.params.id);

  if (!row) throw new PortalError("Request not found.", 404);
  if (!row.email) throw new PortalError("This request has no email address.", 400);
  if (row.declined_at) throw new PortalError("This request was declined.", 409);

  const parts = String(row.full_name ?? "").trim().split(/\s+/).filter(Boolean);

  return {
    id: String(row.id),
    email: row.email,
    firstName: row.first_name || parts[0] || null,
    lastName: row.last_name || parts.slice(1).join(" ") || null,
  };
}

function agreementPoint(id) {
  return AGREEMENT.points.find((point) => point.id === id);
}

// Makes the agreement link for a request and emails it.
async function issueAndSend(req, person, { existing = false } = {}) {
  const issued = await issueAgreement({
    submissionId: person.id,
    email: person.email,
    firstName: person.firstName,
    lastName: person.lastName,
    ttlMs: agreementLinkMs(),
    createdById: req.user.sub,
    createdByName: `${req.user.firstName} ${req.user.lastName}`.trim(),
  });

  if (!issued) throw new PortalError("This person has already signed the agreement.", 409);

  const sent = await sendRescuerAgreementEmail({
    agreementId: issued.id,
    email: person.email,
    firstName: person.firstName,
    code: issued.code,
    expiresAt: issued.expiresAt,
    existing,
    actor: actorOf(req),
  });

  await recordEmail(issued.id, sent);

  return { ok: true, expiresAt: issued.expiresAt, email: { status: sent.status, error: sent.error } };
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = (value, max) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");

export function registerRescuerAgreementRoutes(app, { requireAuth, requireAdmin }) {
  app.post("/api/wix-rescuer-submissions/:id/agreement", requireAuth, requireSuperAdmin, requireDatabase, (req, res) =>
    handle(res, async () => issueAndSend(req, await requestOf(req)), "rescuer agreement approval"),
  );

  // The email a decline would send, for the preview in the decline dialog. Nothing is sent or saved.
  app.get("/api/wix-rescuer-submissions/:id/decline-preview", requireAuth, requireSuperAdmin, requireDatabase, (req, res) =>
    handle(
      res,
      async () => {
        const person = await requestOf(req);
        const { subject, html } = rescuerDeclineContent({ firstName: person.firstName });

        return { to: person.email, subject, html };
      },
      "rescuer decline preview",
    ),
  );

  app.post("/api/wix-rescuer-submissions/:id/decline", requireAuth, requireSuperAdmin, requireDatabase, (req, res) =>
    handle(
      res,
      async () => {
        const person = await requestOf(req);
        const actor = actorOf(req);

        if (!(await declineSubmission(person.id, actor.name))) throw new PortalError("This request can no longer be declined. An agreement was already sent.", 409);

        const sent = await sendRescuerRequestDeclinedEmail({ requestId: person.id, email: person.email, firstName: person.firstName, actor });

        await recordDeclineEmail(person.id, sent);

        return { ok: true, email: { status: sent.status, error: sent.error } };
      },
      "rescuer request decline",
    ),
  );

  // An existing partner has no Wix request: one is made for them, and the
  // agreement goes out the same way.
  app.post("/api/admin/rescuer-invitations", requireAuth, requireSuperAdmin, requireDatabase, (req, res) =>
    handle(
      res,
      async () => {
        const firstName = text(req.body?.firstName, 100);
        const lastName = text(req.body?.lastName, 100);
        const email = text(req.body?.email, 320);

        if (!firstName || !lastName) throw new PortalError("First name and last name are required.", 400);
        if (!EMAIL_PATTERN.test(email)) throw new PortalError("Enter a valid email address.", 400);
        if (await findUserByEmail(email)) throw new PortalError("An account with this email already exists.", 409);

        const { id } = await insertInvitedSubmission({ firstName, lastName, email });

        return issueAndSend(req, { id, email, firstName, lastName }, { existing: true });
      },
      "rescuer invitation",
    ),
  );

  app.post("/api/wix-rescuer-submissions/:id/signup-link", requireAuth, requireAdmin, requireDatabase, (req, res) =>
    handle(
      res,
      async () => {
        const person = await requestOf(req);
        const issued = await reissueSignup(person.id, signupLinkMs());

        if (!issued) throw new PortalError("A sign-up link can only be sent after the agreement is signed, and until the person has signed up.", 409);

        const { agreement } = issued;
        const sent = await sendRescuerSignedEmail({
          agreementId: agreement.id,
          email: agreement.email,
          firstName: agreement.firstName,
          signupCode: issued.code,
          signupExpiresAt: issued.expiresAt,
          resend: true,
          actor: actorOf(req),
        });

        await recordEmail(agreement.id, sent);

        return { ok: true, expiresAt: issued.expiresAt, email: { status: sent.status, error: sent.error } };
      },
      "rescuer sign-up link",
    ),
  );

  app.get("/api/public/rescuer-agreements/signup/:code", validCode, requireDatabase, (req, res) =>
    handle(
      res,
      async () => {
        const agreement = await findOpenSignup(req.params.code);

        if (!agreement) throw new PortalError(GONE, 404);

        // The phone number the person gave on the Wix form, so the form need not ask for it again.
        const submission = await getSubmission(agreement.submissionId);

        return {
          firstName: agreement.firstName,
          lastName: agreement.lastName,
          email: agreement.email,
          phone: submission?.phone ?? null,
          // What the person saved with "Save draft", or null.
          draft: await getSignupDraft(req.params.code),
        };
      },
      "rescuer sign-up link check",
    ),
  );

  // "Save draft" on the form: keeps the answers so the person can come back with
  // the same link. Only the form's own questions are kept, and the link is the
  // only credential, as for the form itself.
  app.put("/api/public/rescuer-agreements/signup/:code/draft", validCode, requireDatabase, (req, res) =>
    handle(
      res,
      async () => {
        const answers = req.body?.answers;

        if (!answers || typeof answers !== "object" || Array.isArray(answers)) throw new PortalError("The answers are missing.", 400);

        const draft = cleanRescuerAnswers(answers);

        if (JSON.stringify(draft).length > MAX_DRAFT_CHARS) throw new PortalError("The draft is too long.", 400);
        if (!(await saveSignupDraft(req.params.code, draft))) throw new PortalError(GONE, 404);

        return { ok: true };
      },
      "rescuer form draft",
    ),
  );

  app.get("/api/public/rescuer-agreements/:code", validCode, requireDatabase, (req, res) =>
    handle(
      res,
      async () => {
        const agreement = await findOpenAgreement(req.params.code);

        if (!agreement) throw new PortalError(GONE, 404);

        return {
          firstName: agreement.firstName,
          version: AGREEMENT.version,
          date: AGREEMENT.date,
          file: AGREEMENT.file,
          goldStandardFile: AGREEMENT.goldStandardFile,
          summary: AGREEMENT.summary,
          points: AGREEMENT.points,
          expiresAt: agreement.expiresAt,
        };
      },
      "rescuer agreement check",
    ),
  );

  app.post("/api/public/rescuer-agreements/:code/sign", validCode, requireDatabase, (req, res) =>
    handle(
      res,
      async () => {
        const typedName = typeof req.body?.typedName === "string" ? req.body.typedName.replace(/\s+/g, " ").trim() : "";
        const ids = Array.isArray(req.body?.points) ? [...new Set(req.body.points)] : [];

        if (typedName.length < 2) throw new PortalError("Type your full name to sign.", 400);
        if (typedName.length > MAX_NAME) throw new PortalError("The name is too long.", 400);
        if (!ids.every((id) => typeof id === "string" && agreementPoint(id))) throw new PortalError("Some of the points are not part of this agreement.", 400);
        // Every point is compulsory: the partner must understand all of it.
        if (ids.length !== AGREEMENT.points.length) throw new PortalError("Tick every point to sign.", 400);

        // The text of each ticked point is kept with the signature.
        const points = ids.map((id) => agreementPoint(id));
        const signed = await signAgreement(req.params.code, {
          signedName: typedName,
          version: AGREEMENT.version,
          fileHash: agreementFileHash(),
          points,
          signupTtlMs: signupLinkMs(),
        });

        if (!signed) throw new PortalError(GONE, 404);

        const { agreement, signupCode, signupExpiresAt } = signed;
        const sent = await sendRescuerSignedEmail({
          agreementId: agreement.id,
          email: agreement.email,
          firstName: agreement.firstName,
          signedName: typedName,
          version: AGREEMENT.version,
          signedAt: agreement.signedAt,
          fileHash: agreementFileHash(),
          points,
          signupCode,
          signupExpiresAt,
          actor: { id: `agreement-${agreement.id}`, name: typedName },
        });

        await recordEmail(agreement.id, sent).catch((err) => console.error("Rescuer agreement: couldn't record the email.", err.message));

        // The bell for Mia: a signed agreement is a step that needs her.
        notifySuperAdmins({
          type: NOTIFICATIONS_STATUS_OPTIONS.TYPE.AGREEMENT_SIGNED,
          message: `${typedName} signed the Rescue Partner Agreement`,
          actor: { id: `agreement-${agreement.id}`, name: typedName },
          target: { boardId: "rescuer_agreements", itemId: agreement.id, name: typedName },
          link: "/rescuers?tab=requests",
        });

        // The page opens the sign-up with this code, so a failed email does not stop the person.
        return { ok: true, signupCode };
      },
      "rescuer agreement signature",
    ),
  );
}
