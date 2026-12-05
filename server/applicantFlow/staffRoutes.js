import { isDatabaseBoard } from "../database/switches.js";
import { send, InputError } from "../database/boardRecords.js";
import { getApplication } from "../applications.js";
import { canAccessApplication } from "../applicationAccess.js";
import { createLink, linksOf } from "../applicantLinks/store.js";
import { sendApplicantEmail } from "../mail/applicantEmails.js";
import { emailActor, FIRST_NAME, isUae } from "./common.js";
import { refereesOf } from "./referees.js";
import { getFormAnswers } from "../preAdoption/answersStore.js";
import { FORM2_FORM_ID } from "./form2.js";
import { matchView } from "./matchView.js";

// Emails to the applicant and the referees, sent by a volunteer from the application page
// (docs/application-flow.md). All of them come from the shared IBKT address with the volunteer's name.
//
//   GET  /api/applications/:id/applicant-emails   { templates, links, referees, bookingConfigured, formVersion }
//   POST /api/applications/:id/applicant-emails   { template, message? }
//   POST /api/applications/:id/referee-requests   { slot }   sends (or sends again) the request to one referee
//   GET  /api/applications/:id/match-view         the match view and the Call 2 pack
//
// Admins and the application's Case Owner only, like the rest of the application page.

const MESSAGE_MAX = 3000;
const SEND_LIMIT_PER_HOUR = 30;
const HOUR_MS = 60 * 60 * 1000;
const sent = new Map();

// Staff templates: the key, its label and whether the volunteer writes the text.
export const STAFF_TEMPLATES = [
  { key: "booking", label: "Book Call 1", needsMessage: false },
  { key: "video", label: "Request the home video", needsMessage: false },
  { key: "references", label: "Send the second form", needsMessage: false },
  { key: "more", label: "Ask for more information", needsMessage: true },
  { key: "update", label: "Send an update", needsMessage: true },
  // The emails Jotform's workflow sent when an application ends. They send the email only: Reject or Withdrawn closes
  // the application. A personal note is optional.
  { key: "decline", label: "Decline the application", needsMessage: false, optionalMessage: true, note: "Sends the email only. Use Reject to close the application." },
  { key: "adoptedElsewhere", label: "Adopted elsewhere or no longer adopting", needsMessage: false, optionalMessage: true, note: "Sends the email only. Use Withdrawn to close the application." },
  { key: "fostering", label: "Suggest fostering", needsMessage: false, optionalMessage: true, note: "Sends the email with a link to the foster application. It does not change the stage." },
];

// A cap of SEND_LIMIT_PER_HOUR emails an hour for each volunteer, kept in memory: a stuck button or a
// loop cannot flood applicants. Answers true when the send is allowed (and counted).
function allowed(userId) {
  const now = Date.now();
  const recent = (sent.get(userId) ?? []).filter((time) => now - time < HOUR_MS);

  if (recent.length >= SEND_LIMIT_PER_HOUR) {
    sent.set(userId, recent);
    return false;
  }

  recent.push(now);
  sent.set(userId, recent);

  return true;
}

function bookingUrl() {
  return process.env.IBKT_BOOKING_URL?.trim() || null;
}

// The link an applicant is sent for a template, made here so each send gets its own working link.
async function linkFields(template, application, actor) {
  if (template === "booking") {
    const url = bookingUrl();

    if (!url) throw new InputError("The booking link isn't set up yet (IBKT_BOOKING_URL on the server).");

    return { url };
  }

  if (template === "video") {
    const link = await createLink({ purpose: "video", applicationId: application.id, email: application.email, by: actor });

    return { code: link.code };
  }

  if (template === "references") {
    // One personal link for everyone: the page shows the UAE version (with the adoption agreement) or the UK version
    // from the application's country.
    const link = await createLink({ purpose: "form2", applicationId: application.id, email: application.email, by: actor });

    return { code: link.code };
  }

  return {};
}

async function sendToApplicant(user, applicationId, body) {
  const template = STAFF_TEMPLATES.find((item) => item.key === body?.template);

  if (!template) throw new InputError("Choose which email to send.");

  const message = typeof body?.message === "string" ? body.message.trim() : "";

  if (template.needsMessage && !message) throw new InputError("Write the message to send.");
  if (message.length > MESSAGE_MAX) throw new InputError(`The message can be at most ${MESSAGE_MAX} characters.`);

  const application = await getApplication(applicationId);

  if (!application) return null;
  if (!application.email) throw new InputError("This application has no email address.");
  if (!allowed(String(user.sub))) throw new InputError("You have sent a lot of emails in the last hour. Please try again later.");

  const actor = emailActor(user);
  const fields = { first: FIRST_NAME(application.name), message, ...(await linkFields(template.key, application, actor)) };
  const result = await sendApplicantEmail({ template: template.key === "references" ? "references" : template.key, applicationId, to: application.email, fields, actor });

  if (result.status === "failed") throw new InputError(`The email could not be sent: ${result.error}`);
  if (result.status === "skipped") throw new InputError(result.error || "Email isn't set up on this server, so nothing was sent.");

  return { sent: true, to: application.email };
}

async function sendRefereeRequest(user, applicationId, slot) {
  if (![1, 2, 3].includes(slot)) throw new InputError("Choose a referee from 1 to 3.");

  const application = await getApplication(applicationId);

  if (!application) return null;

  const referee = refereesOf(application).find((item) => item.slot === slot);

  if (!referee?.email) throw new InputError(`Referee ${slot} has no email address on the application.`);
  if (!allowed(String(user.sub))) throw new InputError("You have sent a lot of emails in the last hour. Please try again later.");

  const actor = emailActor(user);
  const link = await createLink({ purpose: "referee", applicationId, refereeSlot: slot, email: referee.email, recipientName: referee.name, by: actor });
  const result = await sendApplicantEmail({
    template: "refereeRequest",
    applicationId,
    to: referee.email,
    fields: { refereeFirst: FIRST_NAME(referee.name), applicantName: application.name, code: link.code },
    actor,
  });

  if (result.status === "failed") throw new InputError(`The email could not be sent: ${result.error}`);
  if (result.status === "skipped") throw new InputError(result.error || "Email isn't set up on this server, so nothing was sent.");

  return { sent: true, to: referee.email };
}

export function registerApplicantStaffRoutes(app, { requireAuth }) {
  const onlyInDatabase = (req, res, next) =>
    isDatabaseBoard("applications") ? next() : res.status(409).json({ error: "Applications are still kept on Monday on this server." });

  async function guard(req, res, next) {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: "Invalid application id." });

    try {
      if (!(await canAccessApplication(req.user, req.params.id))) return res.status(403).json({ error: "Only Admins and this application's Case Owner can email the applicant." });
    } catch (err) {
      console.error("Applicant email access check failed:", err);
      return res.status(500).json({ error: "The email request failed." });
    }

    next();
  }

  app.get("/api/applications/:id/applicant-emails", requireAuth, onlyInDatabase, guard, (req, res) =>
    send(
      res,
      (async () => {
        const application = await getApplication(req.params.id);

        if (!application) return null;

        return {
          templates: STAFF_TEMPLATES,
          bookingConfigured: Boolean(bookingUrl()),
          formVersion: isUae(application) ? "uae" : "uk",
          email: application.email,
          referees: refereesOf(application).map(({ slot, name, email }) => ({ slot, name, email })),
          // The links with their state, never their codes.
          links: await linksOf(req.params.id),
        };
      })(),
      "applicant emails request",
    ),
  );

  // The adopter, the matched cat and the call notes side by side, with the Call 2 pack (matchView.js).
  app.get("/api/applications/:id/match-view", requireAuth, onlyInDatabase, guard, (req, res) => send(res, matchView(req.params.id, req.user.role), "match view request"));

  // What the applicant answered in Form 2 (files are only counted), for the Overview card.
  app.get("/api/applications/:id/form2-answers", requireAuth, onlyInDatabase, guard, (req, res) =>
    send(res, getFormAnswers(req.params.id, FORM2_FORM_ID).then((saved) => saved ?? { answers: null, createdAt: null }), "form 2 answers request"),
  );

  app.post("/api/applications/:id/applicant-emails", requireAuth, onlyInDatabase, guard, (req, res) => send(res, sendToApplicant(req.user, req.params.id, req.body), "applicant email request"));

  app.post("/api/applications/:id/referee-requests", requireAuth, onlyInDatabase, guard, (req, res) => send(res, sendRefereeRequest(req.user, req.params.id, Number(req.body?.slot)), "referee request"));
}
