import { CATS_STATUS_OPTIONS } from "../../src/constants/statuses/catsStatuses.js";
import { FOSTERS_STATUS_OPTIONS } from "../../src/constants/statuses/fostersStatuses.js";
import { readinessProblems } from "../../src/constants/catReadiness.js";
import { PORTAL_FILE_RULES } from "../../src/constants/rescuerPortal.js";
import { InputError, actorOf, optionLabels } from "../database/boardRecords.js";
import { CATS } from "../../src/constants/boards/cats.js";
import { changeCat, getCat } from "../cats.js";
import { toPhoneValue } from "../phoneValue.js";
import { findFosterByEmail, createUnregisteredFoster } from "../catShareLinks/fosters.js";
import { handle, PortalError, myRescuerId, onlyInDatabase, ownCat, storeCatFile, upload } from "../rescuerPortal/routes.js";
import { profileValues, profileChanges } from "../rescuerPortal/catProfile.js";
import { createInvitation, InvitationLimitError, recordInvitationEmail, findOpenInvitation, markOpened, markSaved, claimPartnerNotice } from "./invitations.js";
import { sendFosterInvitationEmail, sendPartnerInvitationCopyEmail, sendPartnerFosterSavedEmail } from "../mail/catFormEmails.js";
import { ROLES } from "../../src/constants/roles.js";

// The cat form for a foster (docs/cat-form.md, brief item 2.1a). A Rescue Partner
// asks the foster of one of their cats to fill in the cat's form. The foster opens a
// link from the email, with no account, and works on the same draft the partner
// has: the answers are written onto the cat, and only the partner submits.
//
// Rescue Partner (signed in; their own cats only, while the cat is Intake):
//   POST /api/rescuer-portal/cats/:id/foster-invitation   { firstName, lastName, email }
//        emails the foster the link and the partner a copy -> { ok, email: { status, error? } }
//
// Public (the code in the address is the only credential, and the rate limiter of
// /api/public applies):
//   GET  /api/public/cat-form/:code         the foster, the cat's answers and what is missing
//   POST /api/public/cat-form/:code         { foster: { firstName, lastName, email, phone }, answers } saves
//   POST /api/public/cat-form/:code/files   multipart { kind, file }
//
// The link opens one cat. It stops working after 3 days, when a newer link is made
// for the cat, and as soon as IBKT starts working on the cat (status no longer
// Intake). The foster never sees or sets the cat's name or microchip number.

const STATUS = CATS_STATUS_OPTIONS.STATUS;
const CODE_PATTERN = /^[A-Za-z0-9_-]{20,100}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GONE = "This link has expired or has been replaced. Reply to the email you got and IBKT will send a new one.";
const CLOSED = "IBKT has started working on this cat, so the form is closed. Thank you for your help.";
const SUBMITTED = "The profile was already sent to IBKT, so it can no longer be changed from this link. Thank you! If something needs changing, tell the person who asked you.";
const FOSTER_FORBIDDEN = ["name", "microchipNumber"];
const FILE_KINDS = Object.keys(PORTAL_FILE_RULES);
const MAX_INVITATIONS_PER_HOUR = 20;
// The partner is emailed about the foster's saves at most this often.
const NOTICE_GAP_MS = 30 * 60 * 1000;
const LINKABLE_FOSTER_STATUSES = [FOSTERS_STATUS_OPTIONS.STATUS.ACTIVE, FOSTERS_STATUS_OPTIONS.STATUS.NOT_YET_REGISTERED];
const MAX_NAME = 100;

const cleanName = (value) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, MAX_NAME) : "");
const firstNameOf = (fullName) => String(fullName ?? "").trim().split(/\s+/)[0] || "there";

function validCode(req, res, next) {
  if (CODE_PATTERN.test(String(req.params.code))) return next();

  res.status(404).json({ error: GONE });
}

function onlyRescuers(req, res, next) {
  if (req.user?.role !== ROLES.RESCUER) return res.status(403).json({ error: "Only rescuers can use this." });

  next();
}

// The open invitation of the link and its cat, or throws: a link that stopped working is
// 404, a cat IBKT has taken over is 410.
async function openForm(code, { forWrite = false } = {}) {
  const invitation = await findOpenInvitation(code);

  if (!invitation) throw new PortalError(GONE, 404);

  const cat = await getCat(invitation.catId);

  if (!cat) throw new PortalError(GONE, 404);
  if (cat.status !== STATUS.INTAKE) throw new PortalError(CLOSED, 410);
  if (forWrite && cat.formSubmittedAt) throw new PortalError(SUBMITTED, 409);

  return { invitation, cat };
}

// What the foster is shown: the cat's answers without what they may not see.
function fosterView(cat) {
  const values = profileValues(cat);

  for (const key of FOSTER_FORBIDDEN) delete values[key];

  return values;
}

const fileNames = (cat) => Object.fromEntries(FILE_KINDS.map((kind) => [kind, (cat[kind] ?? []).map((file) => ({ name: file.name }))]));

export function registerCatFormRoutes(app, { requireAnyAuth }) {
  const guard = [requireAnyAuth, onlyRescuers, onlyInDatabase];

  app.post("/api/rescuer-portal/cats/:id/foster-invitation", ...guard, (req, res) =>
    handle(
      res,
      async () => {
        await myRescuerId(req);

        const cat = await ownCat(req, req.params.id);

        if (cat.status !== STATUS.INTAKE) throw new PortalError("IBKT has started working on this cat, so it can't be sent to a foster now.", 409);

        const foster = { firstName: cleanName(req.body?.firstName), lastName: cleanName(req.body?.lastName), email: String(req.body?.email ?? "").trim() };

        if (!foster.firstName || !foster.lastName) throw new PortalError("Enter the foster's first name and surname.", 400);
        if (!EMAIL_PATTERN.test(foster.email) || foster.email.length > 320) throw new PortalError("Enter the foster's email address.", 400);

        const partnerName = `${req.user.firstName ?? ""} ${req.user.lastName ?? ""}`.trim() || "Your Rescue Partner";
        let issued;

        try {
          issued = await createInvitation({ catId: cat.id, invitedBy: { id: req.user.sub, name: partnerName, email: req.user.email }, foster, maxPerHour: MAX_INVITATIONS_PER_HOUR });
        } catch (err) {
          if (err instanceof InvitationLimitError) throw new PortalError("You have sent a lot of invitations in the last hour. Try again later.", 429);

          throw err;
        }

        const actor = actorOf(req);
        const sent = await sendFosterInvitationEmail({
          catId: cat.id,
          cat,
          email: foster.email,
          fosterFirstName: foster.firstName,
          partnerFirstName: firstNameOf(partnerName),
          code: issued.code,
          actor,
        });

        await recordInvitationEmail(issued.id, sent);

        // A copy for the partner (never stops the invitation).
        if (req.user.email) {
          sendPartnerInvitationCopyEmail({
            catId: cat.id,
            cat,
            email: req.user.email,
            partnerFirstName: firstNameOf(partnerName),
            fosterName: `${foster.firstName} ${foster.lastName}`,
            fosterEmail: foster.email,
            expiresAt: issued.expiresAt,
            actor,
          }).catch((err) => console.error("Cat form: couldn't send the partner a copy.", err.message));
        }

        return { ok: true, email: { status: sent.status, error: sent.error } };
      },
      "cat form invitation",
    ),
  );

  app.get("/api/public/cat-form/:code", validCode, onlyInDatabase, (req, res) =>
    handle(
      res,
      async () => {
        const { invitation, cat } = await openForm(req.params.code);

        await markOpened(invitation.id);

        return {
          catName: cat.name,
          partnerFirstName: firstNameOf(invitation.invitedByName),
          foster: { firstName: invitation.fosterFirstName, lastName: invitation.fosterLastName, email: invitation.fosterEmail, phone: invitation.fosterPhone },
          values: fosterView(cat),
          options: { breed: await optionLabels("cats", CATS.COLUMNS.BREED), colour: await optionLabels("cats", CATS.COLUMNS.COLOUR) },
          files: fileNames(cat),
          missing: readinessProblems(cat).map((problem) => problem.label),
          savedAt: invitation.savedAt,
          // The partner has submitted the form: the link only shows it from now on.
          submitted: Boolean(cat.formSubmittedAt),
          expiresAt: invitation.expiresAt,
        };
      },
      "cat form for a foster",
    ),
  );

  app.post("/api/public/cat-form/:code", validCode, onlyInDatabase, (req, res) =>
    handle(
      res,
      async () => {
        const { invitation, cat } = await openForm(req.params.code, { forWrite: true });
        const body = req.body ?? {};
        const person = body.foster ?? {};
        const foster = { firstName: cleanName(person.firstName), lastName: cleanName(person.lastName), email: String(person.email ?? "").trim() };

        if (!foster.firstName || !foster.lastName) throw new PortalError("Enter your first name and surname.", 400);
        if (!EMAIL_PATTERN.test(foster.email) || foster.email.length > 320) throw new PortalError("Enter your email address.", 400);

        const phone = toPhoneValue(person.phone);

        if (phone.error) throw new PortalError(phone.error, 400);

        const answers = body.answers;

        if (!answers || typeof answers !== "object" || Array.isArray(answers)) throw new PortalError("The answers are missing.", 400);

        const fullName = `${foster.firstName} ${foster.lastName}`;
        const actor = { id: `foster-invitation-${invitation.id}`, name: fullName };
        const changes = await profileChanges(answers, cat, { forbid: FOSTER_FORBIDDEN });

        // Who the cat is with, when nobody has said yet.
        if (!changes.fosterContact && (!cat.fosterContact || cat.fosterContact === "N/A")) changes.fosterContact = fullName;

        // The foster's own record (Fosters), found by email or added as "Not yet
        // registered", and the cat is linked to it. This is only for the address the
        // partner invited: the link has no account behind it, so an email typed here
        // that differs is kept as text in "Who is the cat with now?" and never
        // attaches the cat to someone else's record. A problem here never loses the answers.
        let fosterId = invitation.fosterId;
        const invited = foster.email.toLowerCase() === String(invitation.fosterEmail).trim().toLowerCase();

        if (!invited && !changes.fosterContact && !cat.linkedFosterId) changes.fosterContact = `${fullName} (${foster.email})`;

        if (!fosterId && invited) {
          try {
            const found = await findFosterByEmail(foster.email);

            if (found && !LINKABLE_FOSTER_STATUSES.includes(found.status)) {
              fosterId = null;
            } else {
              fosterId = found?.id ?? (await createUnregisteredFoster({ ...foster, phone: person.phone }));
            }

            if (fosterId && !cat.linkedFosterId) changes.linkedFosterId = fosterId;
          } catch (err) {
            console.error("Cat form: couldn't make the foster record.", err.message);
          }
        }

        if (Object.keys(changes).length > 0) await changeCat(actor, cat.id, changes);

        await markSaved(invitation.id, { firstName: foster.firstName, lastName: foster.lastName, phone: phone.value.phone, fosterId });

        // The partner is told, at most every 30 minutes (the saves may be many).
        if (invitation.invitedByEmail && (await claimPartnerNotice(invitation.id, NOTICE_GAP_MS))) {
          sendPartnerFosterSavedEmail({
            catId: cat.id,
            cat,
            email: invitation.invitedByEmail,
            partnerFirstName: firstNameOf(invitation.invitedByName),
            fosterName: fullName,
            fosterFirstName: foster.firstName,
          }).catch((err) => console.error("Cat form: couldn't tell the partner.", err.message));
        }

        const updated = await getCat(cat.id);

        return {
          ok: true,
          saved: Object.keys(changes).length,
          missing: readinessProblems(updated).map((problem) => problem.label),
        };
      },
      "cat form save for a foster",
    ),
  );

  app.post(
    "/api/public/cat-form/:code/files",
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
          const { invitation, cat } = await openForm(req.params.code, { forWrite: true });

          if (!FILE_KINDS.includes(req.body?.kind)) throw new InputError(`kind must be one of ${FILE_KINDS.join(", ")}.`);

          const who = `foster ${invitation.fosterFirstName} ${invitation.fosterLastName}`.trim();

          return storeCatFile({ cat, kind: req.body.kind, file: req.file, actor: { id: `foster-invitation-${invitation.id}`, name: who }, who });
        },
        "cat form file for a foster",
      ),
  );
}
