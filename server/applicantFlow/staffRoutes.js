import { isDatabaseBoard } from "../database/switches.js";
import { send, InputError } from "../database/boardRecords.js";
import { getApplication } from "../applications.js";
import { canAccessApplication } from "../applicationAccess.js";
import { createLink, linksOf } from "../applicantLinks/store.js";
import { sendApplicantEmail, applicantEmailPreview } from "../mail/applicantEmails.js";
import { emailActor, FIRST_NAME, isUae } from "./common.js";
import { refereesOf } from "./referees.js";
import { getFormAnswers } from "../preAdoption/answersStore.js";
import { FORM2_FORM_ID } from "./form2.js";
import { matchView } from "./matchView.js";
import { query, isDatabaseEnabled } from "../database/db.js";
import { travelStore } from "../travel/store.js";
import { longDate } from "../mail/goingHomeEmails.js";
import { ACTIVE_APPLICATIONS_STATUS_OPTIONS } from "../../src/constants/statuses/activeApplicationsStatuses.js";
import { TRAVEL_STATUS_OPTIONS } from "../../src/constants/statuses/travelStatuses.js";

// Emails to the applicant and the referees, sent by a volunteer from the application page
// (docs/application-flow.md). All of them come from the shared IBKT address with the volunteer's name.
//
//   GET  /api/applications/:id/applicant-emails   { templates, links, referees, bookingConfigured, formVersion }
//   POST /api/applications/:id/applicant-emails/preview   { template, message? }   what the email will say, nothing sent
//   POST /api/applications/:id/applicant-emails   { template, message? }
//   POST /api/applications/:id/referee-requests   { slot }   sends (or sends again) the request to one referee
//   GET  /api/applications/:id/match-view         the match view and the Call 2 pack
//
// Admins and the application's Case Owner only, like the rest of the application page.

const MESSAGE_MAX = 3000;
const SEND_LIMIT_PER_HOUR = 30;
const HOUR_MS = 60 * 60 * 1000;
const sent = new Map();

// Staff templates: the key, its label and whether the volunteer writes the text (needsMessage) or may add a personal
// note (optionalMessage). Every email is shown before it is sent (client test of 9 Dec 2026).
export const STAFF_TEMPLATES = [
  { key: "booking", label: "Book Call 1", needsMessage: false, optionalMessage: true, note: "Sends the booking link." },
  { key: "video", label: "Request the home video", needsMessage: false, optionalMessage: true, note: "Sends a personal link for the home video." },
  { key: "references", label: "Send the second form", needsMessage: false, optionalMessage: true, note: "Sends a personal link for the second form." },
  { key: "more", label: "Ask for more information", needsMessage: true },
  { key: "update", label: "Send an update", needsMessage: true },
  // The adopter updates at each milestone (4.5): sent from here with an optional personal note.
  { key: "approved", label: "Milestone: adoption approved", needsMessage: false, optionalMessage: true, group: "milestone", note: "Tells the adopter the adoption is approved." },
  { key: "paid", label: "Milestone: fee received", needsMessage: false, optionalMessage: true, group: "milestone", note: "Tells the adopter their fee was received." },
  { key: "flight", label: "Milestone: flight date confirmed", needsMessage: false, optionalMessage: true, group: "milestone", note: "Includes the flight details from the Travel tab." },
  { key: "departed", label: "Milestone: on the way", needsMessage: false, optionalMessage: true, group: "milestone", note: "Tells the adopter the cat has set off." },
  { key: "arrived", label: "Milestone: landed", needsMessage: false, optionalMessage: true, group: "milestone", note: "Tells the adopter the cat has landed." },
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

const STAGES = ACTIVE_APPLICATIONS_STATUS_OPTIONS.ADOPTION_STAGE;
const TRAVEL = TRAVEL_STATUS_OPTIONS.STATUS;

// "Biscuit", or "Biscuit and Rocket" for a pair.
function catNames(application) {
  const names = String(application.linkedCatName ?? "").split(",").map((name) => name.trim()).filter(Boolean);

  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "your cat");
}

// The flight in a sentence for the "flight date confirmed" update, from the Travel tab.
function flightLine(travel) {
  if (!travel?.travelDate) return "";

  return [
    `The flight is on ${longDate(travel.travelDate)}.`,
    travel.departureAirport || travel.arrivalAirport ? `It goes ${[travel.departureAirport && `from ${travel.departureAirport}`, travel.arrivalAirport && `to ${travel.arrivalAirport}`].filter(Boolean).join(" ")}.` : "",
    travel.flightNumber ? `Flight number: ${travel.flightNumber}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

// Which milestone updates fit where the adoption is now, from the application and its Travel record: the keys to suggest.
export function suggestedMilestones(application, travel) {
  const suggested = [];

  if ([STAGES.APPROVED_APPLICATION, STAGES.COMPLETED_APPLICATION].includes(application.adoptionStage)) suggested.push("approved");
  if (application.paymentStatus === "Paid") suggested.push("paid");
  if (travel?.travelDate) suggested.push("flight");
  if (travel?.status === TRAVEL.IN_TRANSIT) suggested.push("departed");
  if (travel?.status === TRAVEL.COMPLETED) suggested.push("arrived");

  return suggested;
}

// When each milestone update was last sent to this address: { approved: "2026-12-06T...", ... }.
async function sentMilestones(address) {
  if (!isDatabaseEnabled() || !address) return {};

  const keys = STAFF_TEMPLATES.filter((item) => item.group === "milestone").map((item) => item.key);
  const { rows } = await query(
    "select kind, max(created_at) as at from email_log where lower(to_address) = lower($1) and kind = any($2) and status = 'sent' group by kind",
    [address, keys.map((key) => `applicant_${key}`)],
  );

  return Object.fromEntries(rows.map((row) => [row.kind.replace(/^applicant_/, ""), new Date(row.at).toISOString()]));
}

// The template and the typed note of a request, checked.
function templateAndMessage(body) {
  const template = STAFF_TEMPLATES.find((item) => item.key === body?.template);

  if (!template) throw new InputError("Choose which email to send.");

  const message = typeof body?.message === "string" ? body.message.trim() : "";

  if (message.length > MESSAGE_MAX) throw new InputError(`The message can be at most ${MESSAGE_MAX} characters.`);

  return { template, message };
}

// The fields of a template that do not depend on its link: the first name, the note, and for a milestone the cat and
// the flight.
async function textFields(template, application, message) {
  const fields = { first: FIRST_NAME(application.name), message };

  if (template.group === "milestone") {
    fields.cat = catNames(application);

    if (template.key === "flight") fields.flightLine = flightLine(await travelStore().findByApplication(application.id).catch(() => null));
  }

  return fields;
}

// What the email will say, shown before it is sent (client test of 9 Dec 2026). Makes no link and sends nothing.
async function previewForApplicant(user, applicationId, body) {
  const { template, message } = templateAndMessage(body);
  const application = await getApplication(applicationId);

  if (!application) return null;

  return applicantEmailPreview(template.key, await textFields(template, application, message), emailActor(user)?.firstName ?? null);
}

async function sendToApplicant(user, applicationId, body) {
  const { template, message } = templateAndMessage(body);

  if (template.needsMessage && !message) throw new InputError("Write the message to send.");

  const application = await getApplication(applicationId);

  if (!application) return null;
  if (!application.email) throw new InputError("This application has no email address.");
  if (!allowed(String(user.sub))) throw new InputError("You have sent a lot of emails in the last hour. Please try again later.");

  const actor = emailActor(user);
  const fields = { ...(await textFields(template, application, message)), ...(await linkFields(template.key, application, actor)) };

  const result = await sendApplicantEmail({ template: template.key, applicationId, to: application.email, fields, actor });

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
          suggested: suggestedMilestones(application, await travelStore().findByApplication(req.params.id).catch(() => null)),
          sent: await sentMilestones(application.email),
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

  app.post("/api/applications/:id/applicant-emails/preview", requireAuth, onlyInDatabase, guard, (req, res) => send(res, previewForApplicant(req.user, req.params.id, req.body), "applicant email preview"));

  app.post("/api/applications/:id/applicant-emails", requireAuth, onlyInDatabase, guard, (req, res) => send(res, sendToApplicant(req.user, req.params.id, req.body), "applicant email request"));

  app.post("/api/applications/:id/referee-requests", requireAuth, onlyInDatabase, guard, (req, res) => send(res, sendRefereeRequest(req.user, req.params.id, Number(req.body?.slot)), "referee request"));
}
