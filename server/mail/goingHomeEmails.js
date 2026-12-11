import { sendOrLog } from "./accountEmails.js";
import { emailName } from "./emailText.js";
import { ibktEmail } from "./ibktEmail.js";
import { appLink } from "./rescuerEmails.js";
import { catWords } from "./catFormEmails.js";

// The emails of the going-home side of an adoption (server/goingHome/, client brief 30 Nov 2026, section 4): to the Rescue
// Partner (the checklist, its reminders, and that the foster finished the list) and to the foster (the going-home list).
// They come from IBKT, end with the team signature and show a button, like the cat form emails. The wording is a draft
// until Mia approves it. Each resolves to { status, error? } and never throws.

const target = (catId) => ({ boardId: "cats", boardName: "Cats", itemId: String(catId) });

function linkOrFailure(path) {
  try {
    return { url: appLink(path) };
  } catch (err) {
    return { failure: { status: "failed", error: err.message } };
  }
}

// "12 January 2027" from "2027-01-12".
export function longDate(isoDate) {
  const date = new Date(`${String(isoDate ?? "").slice(0, 10)}T00:00:00Z`);

  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

const missingLines = (missing) => missing.map((item) => (item.detail ? `${item.label}: ${item.detail}` : item.label)).join("\n");

function partnerBody({ kind, cat, partner, flightDate, dueDate, missing, overdue }) {
  const { name } = catWords(cat);
  const due = longDate(dueDate);
  const flight = longDate(flightDate);

  if (kind === "notice") {
    return {
      subject: `${name}'s adoption is confirmed: what we need before the flight`,
      paragraphs: [
        `Hi ${emailName(partner.firstName)},`,
        `Good news: ${name}'s adoption is confirmed. Thank you for everything you have done to get ${name} here.`,
        due ? `${name} flies on ${flight}. Everything below needs to be ready two weeks before that, by ${due}.` : "The flight is not booked yet. Everything below needs to be ready two weeks before the flight, and we will tell you the date as soon as it is booked.",
        `Still needed:\n${missingLines(missing)}`,
        `Please also start crate training now, so the flight is not the first time ${name} is in a crate.`,
      ],
    };
  }

  // Without a flight date there is no due date yet (client test of 9 Dec 2026: the dates were empty).
  let dueLine = `This is a reminder that ${name}'s checklist is due on ${due}, two weeks before the flight on ${flight}.`;

  if (overdue) dueLine = `The checklist for ${name} was due on ${due}, and there are still things missing. Mia has been told. Please finish them as soon as you can, because the flight is on ${flight}.`;
  else if (!due) dueLine = `This is a reminder about ${name}'s checklist. It is due two weeks before the flight. The flight is not booked yet, and we will tell you the date as soon as it is.`;

  return {
    subject: overdue ? `${name}: the checklist is late` : `A reminder about ${name}'s checklist`,
    paragraphs: [
      `Hi ${emailName(partner.firstName)},`,
      dueLine,
      `Still needed:\n${missingLines(missing)}`,
    ],
  };
}

// The email to the Rescue Partner with their checklist. kind: "notice" (when the adoption is confirmed) or "reminder".
export async function sendChecklistEmail({ kind, cat, partner, flightDate, dueDate, missing, overdue = false, actor = null }) {
  const { url, failure } = linkOrFailure(`/rescuer/cats/${encodeURIComponent(cat.id)}/going-home`);

  if (failure) return failure;

  const body = partnerBody({ kind, cat, partner, flightDate, dueDate, missing, overdue });
  const { html, text } = ibktEmail({ paragraphs: body.paragraphs, button: { label: "Open the checklist", url }, afterButton: ["If something is in the way, just reply to this email and we will help."] });

  return sendOrLog(`going_home_${kind}`, `Going home ${kind} email`, { to: partner.email, subject: body.subject, text, html }, { userName: emailName(partner.firstName), actorId: actor?.id, actorName: actor?.name, target: target(cat.id) });
}

// The email to the foster with the link to the going-home list.
export async function sendFosterListEmail({ cat, fosterName, email, partnerName, url, actor = null }) {
  const { name, him } = catWords(cat);
  const { html, text } = ibktEmail({
    paragraphs: [
      `Hi ${emailName(fosterName)},`,
      `${emailName(partnerName)} has asked if you could help ${name} get ready for the journey to a new home. You know ${him} best, so nobody can tell the new family more about what ${name} likes.`,
      "It takes about 10 minutes. We ask about food, litter, toys, where they sleep and what helps them settle. The new family will use your answers as a shopping list for the first day.",
    ],
    button: { label: `Tell us about ${name}`, url },
    afterButton: ["You do not need an account or a password. The link works for 2 weeks. If it runs out, reply to this email and we will send a new one.", `Thank you for all you have done for ${name}.`],
  });

  return sendOrLog("going_home_foster", "Going home list email to the foster", { to: email, subject: `Can you tell us about ${name}'s likes?`, text, html }, { userName: emailName(fosterName), actorId: actor?.id, actorName: actor?.name, target: target(cat.id) });
}

// The email to the Rescue Partner when the foster has sent the list.
export async function sendListDoneEmail({ cat, partner, fosterName }) {
  const { name } = catWords(cat);
  const { url, failure } = linkOrFailure(`/rescuer/cats/${encodeURIComponent(cat.id)}/going-home`);

  if (failure) return failure;

  const { html, text } = ibktEmail({
    paragraphs: [`Hi ${emailName(partner.firstName)},`, `${emailName(fosterName) || "The foster"} has filled in the going-home list for ${name}.`, "Please read it, correct anything that is not right, and confirm it. IBKT then checks it and sends it to the new family."],
    button: { label: "Check the list", url },
  });

  return sendOrLog("going_home_list_done", "Going home list done email", { to: partner.email, subject: `${name}'s going-home list is ready for you to check`, text, html }, { userName: emailName(partner.firstName), target: target(cat.id) });
}

// The reminder to the foster who has not filled in the list. `url` carries a new link, and the old one stops working.
export async function sendFosterReminderEmail({ cat, fosterName, email, url }) {
  const { name } = catWords(cat);
  const { html, text } = ibktEmail({
    paragraphs: [
      `Hi ${emailName(fosterName)},`,
      `A friendly reminder that we are still waiting for the going-home list for ${name}. The new family will use your answers as a shopping list for the first day, so even a few lines help.`,
    ],
    button: { label: `Tell us about ${name}`, url },
    afterButton: ["The link works for 2 weeks. If something is in the way, just reply to this email and tell us."],
  });

  return sendOrLog("going_home_foster_reminder", "Going home list reminder to the foster", { to: email, subject: `A reminder: ${name}'s going-home list`, text, html }, { userName: emailName(fosterName), target: target(cat.id) });
}

// The email to the Rescue Partner when the foster did not answer the reminders, so the partner can follow up.
export async function sendFosterStalledEmail({ cat, partner, fosterName }) {
  const { name } = catWords(cat);
  const { url, failure } = linkOrFailure(`/rescuer/cats/${encodeURIComponent(cat.id)}/going-home`);

  if (failure) return failure;

  const { html, text } = ibktEmail({
    paragraphs: [
      `Hi ${emailName(partner.firstName)},`,
      `We have emailed ${emailName(fosterName) || "the foster"} three times and the going-home list for ${name} has not been filled in.`,
      "Please contact them, or fill the list in yourself on the page below. You can also send the link to someone else.",
    ],
    button: { label: "Open the going-home page", url },
  });

  return sendOrLog("going_home_foster_stalled", "Going home list not filled in email", { to: partner.email, subject: `${name}: the going-home list has not been filled in`, text, html }, { userName: emailName(partner.firstName), target: target(cat.id) });
}
