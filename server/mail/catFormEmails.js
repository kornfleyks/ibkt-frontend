import { sendOrLog } from "./accountEmails.js";
import { emailName } from "./emailText.js";
import { ibktEmail } from "./ibktEmail.js";
import { appLink } from "./rescuerEmails.js";

// The emails of the cat form (server/catForm/routes.js, docs/cat-form.md). The
// wording is Mia's, from the brief of 30 Nov 2026 (2.1a). They come from IBKT, end
// with the team signature, show a button and never mention Oriel, because a foster
// is not introduced to it. Each resolves to { status, error? } and never throws.

const target = (catId) => ({ boardId: "cats", boardName: "Cats", itemId: String(catId) });

// "him" and "his" from the cat's sex. When the sex is not filled in the name is
// repeated instead of a guess (Mia, 29 Nov).
export function catWords(cat) {
  const name = emailName(cat.name, 80);

  if (cat.gender === "Male") return { name, him: "him", his: "his" };
  if (cat.gender === "Female") return { name, him: "her", his: "her" };

  return { name, him: name, his: `${name}'s` };
}

function linkOrFailure(path) {
  try {
    return { url: appLink(path) };
  } catch (err) {
    return { failure: { status: "failed", error: err.message } };
  }
}

function fosterBody({ cat, fosterFirstName, partnerFirstName }) {
  const { name, him, his } = catWords(cat);

  return {
    paragraphs: [
      `Hi ${emailName(fosterFirstName)},`,
      `${emailName(partnerFirstName)} has asked if you could help us get to know ${name}, the cat you're fostering. You see ${him} every day, so nobody knows better what ${name} is really like.`,
      `It takes about 15 minutes. Have a few clear photos and short videos of ${name} ready, and anything you know about ${his} personality, routine and food.`,
    ],
    buttonLabel: `Tell us about ${name}`,
    after: [
      "You don't need an account or a password. The link works for 3 days, and if it runs out, just reply to this email and we'll send a new one.",
      `Everything you share helps us write ${name}'s profile and find the right home. Thank you for being part of ${his} journey.`,
    ],
  };
}

// The subject, HTML and text of the email to the foster, for a link `url`.
export function fosterInvitationContent({ cat, fosterFirstName, partnerFirstName, url }) {
  const body = fosterBody({ cat, fosterFirstName, partnerFirstName });

  return { subject: `Can you tell us about ${catWords(cat).name}?`, ...ibktEmail({ paragraphs: body.paragraphs, button: { label: body.buttonLabel, url }, afterButton: body.after }) };
}

// The email to the foster with the link to the cat's form.
export async function sendFosterInvitationEmail({ catId, cat, email, fosterFirstName, partnerFirstName, code, actor }) {
  const { url, failure } = linkOrFailure(`/cat-form/${encodeURIComponent(code)}`);

  if (failure) return failure;

  const { subject, html, text } = fosterInvitationContent({ cat, fosterFirstName, partnerFirstName, url });

  return sendOrLog(
    "cat_form_invitation",
    "Cat form invitation email",
    { to: email, subject, text, html },
    { userName: emailName(fosterFirstName), actorId: actor?.id, actorName: actor?.name, target: target(catId) },
  );
}

// The partner gets a copy of every invitation sent for their cat (Mia, 29 Nov).
export async function sendPartnerInvitationCopyEmail({ catId, cat, email, partnerFirstName, fosterName, fosterEmail, expiresAt, actor }) {
  const { name } = catWords(cat);
  const days = Math.max(1, Math.round((new Date(expiresAt) - Date.now()) / (24 * 60 * 60 * 1000)));
  const { html, text } = ibktEmail({
    paragraphs: [
      `Hi ${emailName(partnerFirstName)},`,
      `This is a copy of the email we sent to ${emailName(fosterName)} (${emailName(fosterEmail, 120)}), to ask for help with ${name}'s profile. The link in it works for ${days} days.`,
      `We'll let you know when ${emailName(fosterName)} has filled it in. You check everything and press Submit.`,
    ],
  });

  return sendOrLog(
    "cat_form_invitation_copy",
    "Cat form invitation copy email",
    { to: email, subject: `We asked ${emailName(fosterName)} to tell us about ${name}`, text, html },
    { userName: emailName(partnerFirstName), actorId: actor?.id, actorName: actor?.name, target: target(catId) },
  );
}

// When the foster has saved: the partner is asked to check and press Submit.
export async function sendPartnerFosterSavedEmail({ catId, cat, email, partnerFirstName, fosterName, fosterFirstName }) {
  const { name } = catWords(cat);
  const { url, failure } = linkOrFailure(`/rescuer/cats/${encodeURIComponent(catId)}/form`);

  if (failure) return failure;

  const { html, text } = ibktEmail({
    paragraphs: [
      `Hi ${emailName(partnerFirstName)},`,
      `${emailName(fosterName)} has filled in ${name}'s profile. Have a look, add anything that's still missing, and press Submit when you're happy, so we can review it.`,
    ],
    button: { label: `Check ${name}'s profile`, url },
    afterButton: ["Thank you,"],
  });

  return sendOrLog(
    "cat_form_foster_saved",
    "Cat form foster saved email",
    { to: email, subject: `${emailName(fosterFirstName)} has filled in ${name}'s profile`, text, html },
    { userName: emailName(partnerFirstName), actorId: `foster-${catId}`, actorName: emailName(fosterName), target: target(catId) },
  );
}

// An email to the partner about what a cat still needs, or a link that ran out. `lines`
// are the text: the first lines are paragraphs, and lines that start with "- " are listed
// together. The wording is a draft for Mia to approve.
export async function sendPartnerChaseEmail({ catId, email, partnerFirstName, lines, subject, buttonLabel }) {
  const { url, failure } = linkOrFailure(`/rescuer/cats/${encodeURIComponent(catId)}/form`);

  if (failure) return failure;

  const paragraphs = [`Hi ${emailName(partnerFirstName)},`];
  const bullets = lines.filter((line) => line.startsWith("- "));

  for (const line of lines.filter((entry) => !entry.startsWith("- "))) paragraphs.push(line);
  if (bullets.length) paragraphs.push(bullets.join("\n"));

  const { html, text } = ibktEmail({ paragraphs, button: { label: buttonLabel, url } });

  return sendOrLog(
    "cat_form_partner_chase",
    "Cat form partner reminder email",
    { to: email, subject, text, html },
    { userName: emailName(partnerFirstName), actorId: "system", actorName: "IBKT System", target: target(catId) },
  );
}

// A reminder to a foster who has not started (docs/cat-form.md). The wording is
// a draft for Mia to approve.
export async function sendFosterReminderEmail({ catId, cat, email, fosterFirstName, partnerFirstName, code, expiresAt }) {
  const { url, failure } = linkOrFailure(`/cat-form/${encodeURIComponent(code)}`);

  if (failure) return failure;

  const { name } = catWords(cat);
  const days = Math.max(1, Math.round((new Date(expiresAt) - Date.now()) / (24 * 60 * 60 * 1000)));
  const { html, text } = ibktEmail({
    paragraphs: [
      `Hi ${emailName(fosterFirstName)},`,
      `A quick reminder: ${emailName(partnerFirstName)} asked if you could tell us about ${name}, and we haven't heard from you yet.`,
    ],
    button: { label: `Tell us about ${name}`, url },
    afterButton: [`The link works for ${days} more days. If it has run out, reply to this email and we'll send a new one.`],
  });

  return sendOrLog(
    "cat_form_foster_reminder",
    "Cat form foster reminder email",
    { to: email, subject: `A reminder: can you tell us about ${name}?`, text, html },
    { userName: emailName(fosterFirstName), actorId: "system", actorName: "IBKT System", target: target(catId) },
  );
}
