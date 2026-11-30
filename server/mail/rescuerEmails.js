import { USERS } from "../../src/constants/boards/users.js";
import { sendOrLog } from "./accountEmails.js";
import { emailName } from "./emailText.js";
import { ibktEmail } from "./ibktEmail.js";

// Emails of the rescuer onboarding flow (docs/rescuer-onboarding.md). The
// recipient has no account yet, so each send is filed on the Activity Log
// against the application. Fire-and-forget like the account emails: the
// application itself has already been saved by the time one is sent.
//
// Wording is a draft for the client to approve.

const BOARD = { boardId: "rescuer_applications", boardName: "Rescuer Applications" };

function target(applicationId) {
  return { ...BOARD, itemId: String(applicationId) };
}

// Sent when the Rescue Partner form is submitted: it says thank you and that
// Mia will review. It does not mention Oriel (the partner learns about it in the
// approval email).
export function sendRescuerApplicationReceivedEmail({ applicationId, email, firstName, lastName }) {
  const { html, text } = ibktEmail({
    paragraphs: [
      `Hi ${emailName(firstName)},`,
      "Thank you for signing the agreement and filling in the Rescue Partner form. We have received everything.",
      "Mia will review it and be in touch.",
    ],
  });

  return sendOrLog(
    "rescuer_application_received",
    "Rescue Partner form received email",
    { to: email, subject: "We received your Rescue Partner form", text, html },
    { userName: emailName(`${firstName} ${lastName}`), actorName: "Applicant", target: target(applicationId) },
  );
}

// The app's public address plus a path, for links in emails. APP_BASE_URL is
// the address the app is served from, including any sub-path (for example
// https://kornfleyks.github.io/ibkt-frontend).
export function appLink(path) {
  const base = String(process.env.APP_BASE_URL ?? "").trim().replace(/\/+$/, "");

  if (!base) throw new Error("APP_BASE_URL isn't set on this server, so a link can't be made.");

  return `${base}${path}`;
}

function days(ms) {
  return Math.round(ms / (24 * 60 * 60 * 1000));
}

// The email with the first set-password link. `kind` tells a first link
// (approval) from a replacement (an Admin resent it).
export async function sendRescuerLinkEmail({ kind, applicationId, userId, email, firstName, lastName, code, expiresAt, actor }) {
  const name = emailName(`${firstName} ${lastName}`);
  let setUrl;
  let loginUrl;

  try {
    setUrl = appLink(`/rescuer/set-password?code=${encodeURIComponent(code)}`);
    loginUrl = appLink("/rescuer/login");
  } catch (err) {
    return { status: "failed", error: err.message };
  }

  const validDays = days(expiresAt - Date.now());
  const approved = kind === "approved";
  const content = approved
    ? ibktEmail({
        paragraphs: [
          `Hi ${emailName(firstName)},`,
          "Welcome to the team! You are approved as an IBKT Rescue Partner.",
          "Oriel is IBKT's own system. It is where you add your cats and see where each one is on the way to a new home.",
          "Here is what happens next: create your login with the button below, then add your first cat. From there, IBKT takes care of the profile, the checks and the travel, and we will keep you updated at every step.",
        ],
        button: { label: "Create your login", url: setUrl },
        afterButton: [`The link works once and for ${validDays} days. If it runs out, reply to this email and we will send a new one. After you have created your password, you can sign in at ${loginUrl}`],
      })
    : ibktEmail({
        paragraphs: [`Hi ${emailName(firstName)},`, `Here is a new link to create your Oriel login. It works once and for ${validDays} days.`],
        button: { label: "Create your login", url: setUrl },
        afterButton: [`After you have created your password, you can sign in at ${loginUrl}`],
      });

  return sendOrLog(
    approved ? "rescuer_approved" : "rescuer_link_resent",
    approved ? "Rescue Partner approved email" : "Rescue Partner set-password link email",
    {
      to: email,
      subject: approved ? "You're approved as an IBKT Rescue Partner" : "Your link to create your login",
      ...content,
    },
    {
      userName: name,
      actorId: actor?.id,
      actorName: actor?.name,
      target: applicationId ? target(applicationId) : { boardId: USERS.BOARD_ID, boardName: "Users", itemId: String(userId) },
    },
  );
}

export function sendRescuerRejectedEmail({ applicationId, email, firstName, lastName, reason, actor }) {
  const { html, text } = ibktEmail({
    paragraphs: [
      `Hi ${emailName(firstName)},`,
      "Thank you for becoming part of the Itty Bitty Kitty Tails family of Rescue Partners and for sending us your form. After reviewing everything, we are not able to approve it at this time.",
      reason,
      "You are welcome to get in touch again in the future.",
    ],
  });

  return sendOrLog(
    "rescuer_rejected",
    "Rescue Partner declined email",
    { to: email, subject: "About your Rescue Partner form", text, html },
    { userName: emailName(`${firstName} ${lastName}`), actorId: actor?.id, actorName: actor?.name, target: target(applicationId) },
  );
}
