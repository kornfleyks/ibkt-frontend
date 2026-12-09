import { sendOrLog } from "./accountEmails.js";
import { emailName } from "./emailText.js";
import { ibktEmail } from "./ibktEmail.js";
import { signedAgreementPdf } from "./signedAgreementPdf.js";
import { agreementFileBuffer } from "../rescuerAgreement/config.js";
import { appLink } from "./rescuerEmails.js";

// The emails of the Rescue Partner Agreement (server/rescuerAgreement/routes.js).
// The recipient has no account yet, so each send is filed on the Activity Log
// against the agreement. Each resolves to { status, error? } like the other
// emails and never throws. They come from IBKT, end with the team signature and
// never mention Oriel: the partner is not introduced to it before Mia approves
// them (client brief, 26 and 29 Nov 2026).
//
// Wording is a draft for the client to approve.

const DAY_MS = 24 * 60 * 60 * 1000;
const days = (expiresAt) => Math.max(1, Math.round((new Date(expiresAt) - Date.now()) / DAY_MS));
const target = (agreementId) => ({ boardId: "rescuer_agreements", boardName: "Rescuer Agreements", itemId: String(agreementId) });
const dateText = (date) => new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

function linkOrFailure(path) {
  try {
    return { url: appLink(path) };
  } catch (err) {
    return { failure: { status: "failed", error: err.message } };
  }
}

// The link to read and sign the agreement, sent when Mia approves the request
// after her call (or invites an existing partner: `existing`).
export async function sendRescuerAgreementEmail({ agreementId, email, firstName, code, expiresAt, existing = false, actor }) {
  const { url, failure } = linkOrFailure(`/rescuer-agreement/${encodeURIComponent(code)}`);

  if (failure) return failure;

  const opening = existing
    ? "Thank you for everything you do for the cats. We are putting our partnership with you in writing, in the Rescue Partner Agreement."
    : "Thank you for speaking with us. We would love to go ahead, and the next step is the Rescue Partner Agreement, which puts our partnership in writing.";
  const { html, text } = ibktEmail({
    paragraphs: [`Hi ${emailName(firstName)},`, opening, `Please read it and sign it online. The link works for ${days(expiresAt)} days and can be used once.`],
    button: { label: "Read and sign the agreement", url },
    afterButton: ["After you sign, you will fill in a short form about you and your rescue work, and Mia will review everything and be in touch."],
  });

  return sendOrLog(
    "rescuer_agreement",
    "Rescue Partner Agreement email",
    { to: email, subject: "Your Rescue Partner Agreement", text, html },
    { userName: emailName(firstName), actorId: actor?.id, actorName: actor?.name, target: target(agreementId) },
  );
}

// The signed copy, sent when the agreement is signed: it has the signed record
// and the agreement as PDFs and no link (the page opens the form straight
// away). `resend` is true when an Admin sends a new link to the form later:
// then the email is only the link.
export async function sendRescuerSignedEmail({ agreementId, email, firstName, signedName, version, signedAt, fileHash, points, signupCode, signupExpiresAt, resend = false, actor }) {
  let content;
  let attachments;

  if (resend) {
    const { url, failure } = linkOrFailure(`/become-a-rescuer/${encodeURIComponent(signupCode)}`);

    if (failure) return failure;

    content = ibktEmail({
      paragraphs: [`Hi ${emailName(firstName)},`, `Here is a new link to your Rescue Partner form. It works for ${days(signupExpiresAt)} days and can be used once.`],
      button: { label: "Open the form", url },
    });
  } else {
    const agreementFile = agreementFileBuffer();

    attachments = [{ filename: "Signed-Rescue-Partner-Agreement.pdf", data: signedAgreementPdf({ name: emailName(signedName, 255), signedAt, version, fileHash, points }), contentType: "application/pdf" }];

    if (agreementFile) attachments.push({ filename: "Rescue-Partner-Agreement.pdf", data: agreementFile, contentType: "application/pdf" });

    const form = linkOrFailure(`/become-a-rescuer/${encodeURIComponent(signupCode)}`);

    // A link that cannot be built (no APP_BASE_URL) leaves the email without the form link.
    content = ibktEmail({
      paragraphs: [
        `Hi ${emailName(firstName)},`,
        `Thank you for signing the Rescue Partner Agreement on ${dateText(signedAt)}. Your signed copy is attached.`,
        "Mia will review your agreement and your form, and be in touch.",
        ...(form.url ? ["If you haven't finished your form, continue here."] : []),
      ],
      button: form.url ? { label: "Continue your form", url: form.url } : null,
    });
  }

  return sendOrLog(
    resend ? "rescuer_signup_link" : "rescuer_agreement_signed",
    resend ? "Rescue Partner form link email" : "Rescue Partner Agreement signed email",
    { to: email, subject: resend ? "Your link to the Rescue Partner form" : "Your signed Rescue Partner Agreement", ...content, attachments },
    { userName: emailName(firstName), actorId: actor?.id, actorName: actor?.name, target: target(agreementId) },
  );
}

// The decline email, in the client's approved wording (forms document, Form A, "After the call"). Also what the
// decline dialog shows as a preview, so the two always match. Resolves to { subject, html, text }.
export function rescuerDeclineContent({ firstName }) {
  const { html, text } = ibktEmail({
    paragraphs: [
      `Hi ${emailName(firstName)},`,
      "Thank you for talking with us and for everything you do for the cats in your care. After our call, we don't think we're the right partner for your cats at the moment.",
      "We wish you and them all the very best.",
    ],
  });

  return { subject: "About your Rescue Partner request", html, text };
}

// Sent when Mia declines a request after the call, before an agreement was sent.
export function sendRescuerRequestDeclinedEmail({ requestId, email, firstName, actor }) {
  const { subject, html, text } = rescuerDeclineContent({ firstName });

  return sendOrLog(
    "rescuer_request_declined",
    "Rescue Partner request declined email",
    { to: email, subject, text, html },
    { userName: emailName(firstName), actorId: actor?.id, actorName: actor?.name, target: { boardId: "wix_rescuer_submissions", boardName: "Wix Rescuer Requests", itemId: String(requestId) } },
  );
}
