import { sendOrLog } from "./accountEmails.js";
import { emailName } from "./emailText.js";
import { ibktEmail } from "./ibktEmail.js";
import { appLink } from "./rescuerEmails.js";
import { catWords } from "./catFormEmails.js";

// The emails of Form C, the check-ins about listed cats (server/checkIns/, docs/cat-checkins.md).
// They go to the Rescue Partner, who may forward the link to the foster, come from
// IBKT, end with the team signature and never mention Oriel. Each resolves to
// { status, error? } and never throws. The wording is a draft for Mia to approve: the
// forms document gives the questions but not the text of the email.

const target = (catId) => ({ boardId: "cats", boardName: "Cats", itemId: String(catId) });

function linkOrFailure(code) {
  try {
    return { url: appLink(`/cat-update/${encodeURIComponent(code)}`) };
  } catch (err) {
    return { failure: { status: "failed", error: err.message } };
  }
}

// The check-in, sent every 2 weeks or every month while a cat is listed.
export async function sendCheckInEmail({ catId, cat, email, partnerFirstName, code, expiresAt }) {
  const { url, failure } = linkOrFailure(code);

  if (failure) return failure;

  const { name } = catWords(cat);
  const days = Math.max(1, Math.round((new Date(expiresAt) - Date.now()) / (24 * 60 * 60 * 1000)));
  const { html, text } = ibktEmail({
    paragraphs: [
      `Hi ${emailName(partnerFirstName)},`,
      `We'd love to hear how ${name} is doing while ${catWords(cat).him} waits for a home. It takes about two minutes.`,
    ],
    button: { label: `Tell us how ${name} is doing`, url },
    afterButton: [
      `You don't need to sign in, and you can forward this email to ${name}'s foster so they can answer. The link works for ${days} days.`,
      "Thank you for everything you do for the cats.",
    ],
  });

  return sendOrLog(
    "cat_checkin",
    "Cat check-in email",
    { to: email, subject: `How is ${name} doing?`, text, html },
    { userName: emailName(partnerFirstName), actorId: "system", actorName: "IBKT System", target: target(catId) },
  );
}

// A reminder for a check-in nobody has answered yet.
export async function sendCheckInReminderEmail({ catId, cat, email, partnerFirstName, code, expiresAt }) {
  const { url, failure } = linkOrFailure(code);

  if (failure) return failure;

  const { name } = catWords(cat);
  const days = Math.max(1, Math.round((new Date(expiresAt) - Date.now()) / (24 * 60 * 60 * 1000)));
  const { html, text } = ibktEmail({
    paragraphs: [`Hi ${emailName(partnerFirstName)},`, `A quick reminder: we haven't heard how ${name} is doing yet. It only takes a couple of minutes.`],
    button: { label: `Tell us how ${name} is doing`, url },
    afterButton: [`The link works for ${days} more days.`],
  });

  return sendOrLog(
    "cat_checkin_reminder",
    "Cat check-in reminder email",
    { to: email, subject: `A reminder: how is ${name} doing?`, text, html },
    { userName: emailName(partnerFirstName), actorId: "system", actorName: "IBKT System", target: target(catId) },
  );
}
