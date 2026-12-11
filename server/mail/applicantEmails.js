import { query, isDatabaseEnabled } from "../database/db.js";
import { sendOrLog } from "./accountEmails.js";
import { emailName } from "./emailText.js";
import { ibktEmail } from "./ibktEmail.js";
import { appLink } from "./rescuerEmails.js";

// The emails Oriel sends to adopters and to their referees (client brief, 30 Nov 2026, section 3):
// the confirmation of Form 1, the booking of Call 1, the home video request, a request for more
// information, the second form, a status update, and the reference request with its reminder. They
// come from the shared IBKT address with the volunteer's name ("Sarah at IBKT"), end "Sarah, for the
// IBKT team", and show a button, never a raw link. The wording is a draft until Mia approves it
// (docs/application-flow.md). Each sender resolves to { status, error? } and never throws.
//
// A staff message typed into "more information" or "update" is escaped by ibktEmail like any text.

const target = (applicationId) => ({ boardId: "applications", boardName: "Active Applications", itemId: String(applicationId) });

function linkOrFailure(path) {
  try {
    return { url: appLink(path) };
  } catch (err) {
    return { failure: { status: "failed", error: err.message } };
  }
}

const MESSAGE_PARAGRAPHS_MAX = 12;
const DAILY_LIMIT_PER_ADDRESS = 6;

// A person's name as it is written into an email to someone else (a referee): letters, spaces, hyphens, apostrophes and
// full stops only, so a name typed into a public form cannot carry a web address, an email address or a number into an
// email that comes from IBKT. Falls back to "the applicant".
export function plainName(value, max = 50) {
  const name = String(value ?? "")
    .replace(/[^\p{L}\p{M} '.-]/gu, " ")
    // A full stop only ends a word ("J."): inside one it would make "evil.test" look like a web address.
    .replace(/\.(?=\S)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return name.length >= 2 ? name.slice(0, max).trim() : "the applicant";
}

// True when `address` already got as many emails from IBKT today as one address should (the public forms send email
// to whatever address is typed, so an address cannot be flooded through them). Without a database nothing is counted.
async function overDailyLimit(address) {
  if (!isDatabaseEnabled()) return false;

  const { rows } = await query("select count(*)::int as n from email_log where lower(to_address) = lower($1) and kind like 'applicant\\_%' and created_at > now() - interval '24 hours'", [address]);

  return rows[0].n >= DAILY_LIMIT_PER_ADDRESS;
}

// The paragraphs of a message typed by staff: split on blank lines, trimmed, bounded.
export function messageParagraphs(message) {
  return String(message ?? "")
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .slice(0, MESSAGE_PARAGRAPHS_MAX);
}

// The subject and body of each template: { subject, paragraphs, button?, after? }. `url` is the
// button's address, `message` the volunteer's own text.
const TEMPLATES = {
  received: ({ first }) => ({
    subject: "We have your adoption application",
    paragraphs: [
      `Hi ${first},`,
      "Thank you for applying to adopt a rescue cat. We have received your application and one of our volunteers will read it carefully.",
      "We are all volunteers, so it can take a couple of days for us to get back to you. The next step is usually a friendly call to get to know you, your home and what you are looking for.",
      "There is nothing more you need to do for now.",
    ],
  }),
  // The video and second form emails can be sent at any stage, before or after a call (client test of 9 Dec 2026), so
  // they do not mention a call. Each of these three can carry a personal note from the volunteer.
  booking: ({ first, url, message }) => ({
    subject: "Let's book your adoption call",
    paragraphs: [
      `Hi ${first},`,
      "Thank you for your application. The next step is a call with one of our volunteers, so we can get to know you, your home and the kind of cat who would suit you.",
      "It takes about 30 minutes. Please pick a time that suits you.",
      ...messageParagraphs(message),
    ],
    button: { label: "Book your call", url },
    after: ["If none of the times work, reply to this email and we will find one together."],
  }),
  video: ({ first, url, message }) => ({
    subject: "Please send us a short video of your home",
    paragraphs: [
      `Hi ${first},`,
      "Thank you for your interest in adopting a rescue cat from us. The next step is a short video of your home, so we can see where a cat would live.",
      "A phone video is perfect. Walk through the rooms the cat would use, and show where they would eat, sleep and use a litter tray, and any garden or balcony. Two or three minutes is plenty.",
      ...messageParagraphs(message),
    ],
    button: { label: "Upload your video", url },
    after: ["You do not need an account. The link works for 2 weeks, and if it runs out, reply to this email and we will send a new one."],
  }),
  references: ({ first, url, message }) => ({
    subject: "Your adoption details and references",
    paragraphs: [
      `Hi ${first},`,
      "Thank you for your interest in adopting a rescue cat from us. The next step is a short form with a few details we still need, such as your photo ID and proof of address, your vet, and three people who can speak for you as a cat owner.",
      "We already have your answers from the first form, so we only ask for what is new.",
      ...messageParagraphs(message),
    ],
    button: { label: "Complete your details", url },
    after: ["When you send it, we will email your references for you. The link works for 2 weeks. If it runs out, reply to this email and we will send a new one."],
  }),
  // The three that Jotform's approval workflow sent when an applicant was declined, adopted elsewhere, or was better suited
  // to fostering. They send the email only: the stage is changed with Reject or Withdrawn. A personal note is optional.
  decline: ({ first, message }) => ({
    subject: "About your adoption application",
    paragraphs: [
      `Hi ${first},`,
      "Thank you for applying to adopt a rescue cat, and for the time you gave us.",
      "After careful thought, we are not able to go ahead with your application this time. We make these decisions only with the cat's needs in mind, and it is not a judgement on you as a person.",
      ...messageParagraphs(message),
      "We know this is disappointing. You are welcome to get in touch if you would like to talk about it, and to apply again in the future.",
    ],
  }),
  adoptedElsewhere: ({ first, message }) => ({
    subject: "Thank you for letting us know",
    paragraphs: [
      `Hi ${first},`,
      "Thank you for letting us know that you are no longer adopting from us. We are glad if you have found a companion, and we wish you both a happy life together.",
      ...messageParagraphs(message),
      "If things change, you are always welcome to come back and apply again.",
    ],
  }),
  fostering: ({ first, message, url }) => ({
    subject: "Have you thought about fostering?",
    paragraphs: [
      `Hi ${first},`,
      "Thank you for your interest in giving a cat a home. Having talked it through, we think fostering could suit you well right now.",
      "A foster looks after a rescue cat in their own home until the right family is found. IBKT covers the cat's vet care, and you give a cat the safe place to land that it needs. Many of our fosters later adopt the cat they have looked after.",
      ...messageParagraphs(message),
    ],
    button: { label: "Find out about fostering", url },
    after: ["If you would like to talk about it first, just reply to this email."],
  }),
  // The adopter updates at each milestone of the adoption (client brief, 4.5), with room for a personal note. The
  // wording is a draft until Mia approves it. `cat` is the cat's name, or the names of a pair.
  approved: ({ first, cat, message }) => ({
    subject: `Good news: your adoption of ${emailName(cat, 80)} is approved`,
    paragraphs: [
      `Hi ${first},`,
      `We are delighted to tell you that your application to adopt ${emailName(cat, 80)} has been approved. Thank you for choosing to give a rescue cat a home.`,
      "Next we will send you the adoption contract to read and sign. We will keep you posted at every step on the way.",
      ...messageParagraphs(message),
    ],
  }),
  paid: ({ first, cat, message }) => ({
    subject: "We have received your adoption fee",
    paragraphs: [
      `Hi ${first},`,
      `Thank you, we have received the adoption fee for ${emailName(cat, 80)}.`,
      "Next we plan the journey, and we will tell you as soon as the flight date is confirmed.",
      ...messageParagraphs(message),
    ],
  }),
  flight: ({ first, cat, flightLine, message }) => ({
    subject: `The flight date for ${emailName(cat, 80)}`,
    paragraphs: [
      `Hi ${first},`,
      `The journey for ${emailName(cat, 80)} is booked.`,
      flightLine || "We will send you the flight details soon.",
      "We will be in touch before the flight about how you will collect or receive them.",
      ...messageParagraphs(message),
    ],
  }),
  departed: ({ first, cat, message }) => ({
    subject: `${emailName(cat, 80)} is on the way`,
    paragraphs: [
      `Hi ${first},`,
      `${emailName(cat, 80)} has set off on the journey to you. We will tell you as soon as they have landed.`,
      ...messageParagraphs(message),
    ],
  }),
  arrived: ({ first, cat, message }) => ({
    subject: `${emailName(cat, 80)} has landed`,
    paragraphs: [
      `Hi ${first},`,
      `${emailName(cat, 80)} has landed safely. Thank you for giving them a home, and welcome to the IBKT family.`,
      "Give them time and a quiet space to settle. Hiding at first is normal. We will check in soon to see how it is going, and you can always reply to this email or message us.",
      // Client decision of 9 Dec 2026.
      `Please register ${emailName(cat, 80)} with a vet within the first 3 weeks, once they have settled in. Take their passport and medical records with you to the first visit.`,
      ...messageParagraphs(message),
    ],
  }),
  // The going-home list, as the adopter's shopping list for the first day. `items` is [{ label, value }].
  goingHome: ({ first, cat, items = [], message }) => ({
    subject: `${emailName(cat, 80)}'s going-home list`,
    paragraphs: [
      `Hi ${first},`,
      `Here is what ${emailName(cat, 80)}'s foster family and Rescue Partner say will help them settle in. Think of it as a shopping list for the first day.`,
      ...items.map((item) => `${emailName(item.label, 60)}: ${String(item.value ?? "").slice(0, 1500)}`),
      "Keeping the same food and litter for the first few weeks, and changing them slowly afterwards, is kinder on their tummy.",
      ...messageParagraphs(message),
    ],
  }),
  more: ({ first, message }) => ({
    subject: "A few more questions about your application",
    paragraphs: [`Hi ${first},`, ...messageParagraphs(message)],
  }),
  update: ({ first, message }) => ({
    subject: "An update on your adoption application",
    paragraphs: [`Hi ${first},`, ...messageParagraphs(message)],
  }),
  refereeRequest: ({ refereeFirst, applicantName, url }) => ({
    subject: `A reference for ${applicantName}`,
    paragraphs: [
      `Hi ${refereeFirst},`,
      `${applicantName} has applied to adopt a rescue cat from Itty Bitty Kitty Tails and gave your name as someone who can speak for them. Thank you for being willing to help.`,
      "It takes about 5 minutes. We ask how you know them, and what you have seen of how they care for animals.",
    ],
    button: { label: "Give your reference", url },
    after: ["Your answers are only read by our adoption team. The link works for 3 weeks."],
  }),
  refereeReminder: ({ refereeFirst, applicantName, url }) => ({
    subject: `A gentle reminder: a reference for ${applicantName}`,
    paragraphs: [
      `Hi ${refereeFirst},`,
      `We wrote a few days ago to ask for a reference for ${applicantName}, who is applying to adopt a rescue cat. We have not heard back yet, and the application cannot move on without it.`,
      "If you have a few minutes, we would be very grateful.",
    ],
    button: { label: "Give your reference", url },
    after: ["If you would rather not, just reply to this email and tell us, so we can let the applicant know."],
  }),
  // The adoption contract (docs/contracts.md): the draft to read, the final to read and sign online, and the signed copy.
  // They carry the PDF, so they are sent by the contract routes and are not in the staff's list of templates.
  // `documents` names the cat documents attached with the contract ("vet reports", "passport pages"), or is empty. A
  // missing document is never mentioned (client decision of 9 Dec 2026).
  contractDraft: ({ first, cats, documents, message }) => ({
    subject: "Your draft adoption contract",
    paragraphs: [
      `Hi ${first},`,
      `We are delighted that your adoption of ${cats} has been approved. Attached is a draft of the adoption contract, so you can read it before anything is signed.`,
      ...(documents ? [`We have also attached the ${documents} we have for ${cats}.`] : []),
      "Please read it carefully and reply to this email if you have any questions. This is a draft and there is nothing to sign yet. When you are happy with it, we will send the final contract for you to sign online.",
      ...messageParagraphs(message),
    ],
  }),
  contractFinal: ({ first, cats, url, documents, message }) => ({
    subject: "Your adoption contract to sign",
    paragraphs: [
      `Hi ${first},`,
      `Your final adoption contract for ${cats} is attached, and you can read and sign it online with the button below.`,
      ...(documents ? [`We have also attached the ${documents} we have for ${cats}.`] : []),
      ...messageParagraphs(message),
    ],
    button: { label: "Read and sign your contract", url },
    after: ["Signing takes a minute: you type your full name and confirm that you agree. We will email you a signed copy straight away. The link works for 30 days. If it runs out, reply to this email and we will send a new one."],
  }),
  contractSigned: ({ first, cats }) => ({
    subject: "Your signed adoption contract",
    paragraphs: [`Hi ${first},`, `Thank you for signing the adoption contract for ${cats}. Your signed copy is attached. Please keep it safe.`],
  }),
  applicantReminder: ({ first, kind, url }) => ({
    subject: kind === "video" ? "A reminder: your home video" : kind === "contract" ? "A reminder: your adoption contract" : "A reminder: your adoption details",
    paragraphs: [
      `Hi ${first},`,
      kind === "video"
        ? "A friendly reminder that we are still waiting for the short video of your home. We would love to move your application forward."
        : kind === "contract"
          ? "A friendly reminder that your adoption contract is still waiting for your signature. Once it is signed, we can move your adoption forward."
          : "A friendly reminder that we are still waiting for the form with your details and references. We would love to move your application forward.",
    ],
    button: { label: kind === "video" ? "Upload your video" : kind === "contract" ? "Read and sign your contract" : "Complete your details", url },
    after: ["If something is in the way, or you have changed your mind, just reply to this email and tell us."],
  }),
};

// Where each template's link goes, by its code.
const PATHS = {
  fostering: () => "/become-a-foster",
  video: (code) => `/home-video/${encodeURIComponent(code)}`,
  references: (code) => `/apply/details/${encodeURIComponent(code)}`,
  refereeRequest: (code) => `/reference/${encodeURIComponent(code)}`,
  refereeReminder: (code) => `/reference/${encodeURIComponent(code)}`,
  contractFinal: (code) => `/contract/${encodeURIComponent(code)}`,
  applicantReminder: (code, extra) => (extra?.kind === "video" ? `/home-video/${encodeURIComponent(code)}` : extra?.kind === "contract" ? `/contract/${encodeURIComponent(code)}` : `/apply/details/${encodeURIComponent(code)}`),
};

// The subject, HTML and text of a template. `fields`: first, message, url, applicantName, refereeFirst, kind.
export function applicantEmailContent(template, fields, signedBy) {
  const build = TEMPLATES[template];

  if (!build) throw new Error(`Unknown email "${template}".`);

  const body = build(fields);

  return { subject: body.subject, ...ibktEmail({ paragraphs: body.paragraphs, button: body.button ?? null, afterButton: body.after ?? [], signedBy }) };
}

// What an email will say, for the preview that staff read before sending: { subject, paragraphs, buttons, after, signOff }.
// `buttons` holds only the labels: the personal link is made when the email is sent.
export function applicantEmailPreview(template, fields, signedBy) {
  const build = TEMPLATES[template];

  if (!build) throw new Error(`Unknown email "${template}".`);

  const body = build({ ...fields, first: emailName(fields.first ?? "there", 40) });

  return {
    subject: body.subject,
    paragraphs: body.paragraphs,
    buttons: [].concat(body.button ?? []).map((item) => item.label),
    after: body.after ?? [],
    signOff: signedBy ? `${String(signedBy).replace(/\s+/g, " ").trim().slice(0, 40)}, for the IBKT team` : "The IBKT team",
  };
}

// Sends one email. `fields.code` is the link's code for the templates that carry a link, or `fields.url` is
// given for a booking link. `actor` is the volunteer who sent it: their first name is the sender name and the
// sign-off. Resolves to { status, error? }.
export async function sendApplicantEmail({ template, applicationId, to, fields, actor = null, attachments = undefined }) {
  const first = emailName(fields.first ?? fields.refereeFirst ?? "there", 40);
  let url = fields.url ?? null;

  if (await overDailyLimit(to).catch(() => false)) return { status: "skipped", error: `This address already got ${DAILY_LIMIT_PER_ADDRESS} emails from IBKT today.` };

  if (!url && PATHS[template]) {
    const { url: made, failure } = linkOrFailure(PATHS[template](fields.code, fields));

    if (failure) return failure;

    url = made;
  }

  const content = applicantEmailContent(
    template,
    { ...fields, first, refereeFirst: plainName(fields.refereeFirst ?? first, 40).replace(/^the applicant$/, "there"), applicantName: plainName(fields.applicantName), url },
    actor?.firstName ?? null,
  );

  return sendOrLog(
    `applicant_${template}`,
    `Applicant email (${template})`,
    { to, subject: content.subject, text: content.text, html: content.html, fromName: actor?.firstName ?? null, attachments },
    { userName: first, actorId: actor?.id, actorName: actor?.name, target: target(applicationId) },
  );
}

export const APPLICANT_EMAIL_TEMPLATES = Object.keys(TEMPLATES);
