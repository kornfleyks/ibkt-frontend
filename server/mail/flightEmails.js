import { sendOrLog } from "./accountEmails.js";
import { emailName } from "./emailText.js";
import { ibktEmail } from "./ibktEmail.js";
import { longDate } from "./goingHomeEmails.js";
import { collectionOption, COLLECTION_OPTIONS, BRINGER_LABEL } from "../../src/constants/flights.js";

// The emails of flights and flight day (client brief, 30 Nov 2026, section 5; docs/flights.md): the proposed date to the
// adopter, the Rescue Partner and the foster, its reminders, the collection form, the settling-in guide, the flight number
// and tracker, the foster briefing, the countdown reminder to the Rescue Partner, and the "on their way" and "landed"
// updates. They come from IBKT, end with the team signature and show a button, like the other emails. The wording is a
// draft until Mia approves it. Each sender resolves to { status, error? } and never throws.

const applicationTarget = (id) => ({ boardId: "applications", boardName: "Active Applications", itemId: String(id) });
const catTarget = (id) => ({ boardId: "cats", boardName: "Cats", itemId: String(id) });

function words(cat) {
  const name = emailName(cat.name, 80);

  if (cat.gender === "Male") return { name, him: "him", his: "his", he: "he" };
  if (cat.gender === "Female") return { name, him: "her", his: "her", he: "she" };

  return { name, him: name, his: `${name}'s`, he: name };
}

const list = (values) => values.join("\n");

// A short line for the flight: "12 January 2027, flight BA123, from Larnaca to London Heathrow".
function flightLine(flight) {
  const bits = [longDate(flight.flightDate) || null, flight.flightNumber ? `flight ${emailName(flight.flightNumber, 30)}` : null];
  const route = flight.departureAirport && flight.arrivalAirport ? `from ${emailName(flight.departureAirport, 80)} to ${emailName(flight.arrivalAirport, 80)}` : null;

  return [bits.filter(Boolean).join(", "), route].filter(Boolean).join(", ");
}

const SETTLING_IN = [
  "The 3-3-3 rule is a simple way to think about the first months. It is a guide, not a timetable, and every cat is different.",
  "The first 3 days: your cat is overwhelmed. Expect hiding, little eating and not much interest in you. That is normal. Give them one quiet room with food, water, a litter tray and somewhere to hide, and let them come to you.",
  "The first 3 weeks: your cat starts to learn the routine. Appetite comes back, and they begin to explore and show their personality. Keep feeding times and the food the same, and let them meet the rest of the house one room at a time.",
  "The first 3 months: your cat feels at home. They trust you, know the routine and show their true character. Be patient, because a cat who came on a long journey may need all of this time.",
  "Please keep the food and litter they are used to for the first few weeks, and change them slowly afterwards. If you are worried about their eating, drinking or toileting, call your vet.",
];

// The subject and body of each email: { subject, paragraphs, button?, after? }. `f` holds what that email needs.
const BUILDERS = {
  // The proposed date, for a person (party: adopter, rescuer or foster). `reminder` makes it a nudge.
  proposal: (f) => {
    const { name } = words(f.cat);
    const date = longDate(f.flight.flightDate);
    const intro = {
      adopter: `We are planning ${name}'s flight to you, and the date we have in mind is ${date}.`,
      rescuer: `We are planning ${name}'s flight, and the date we have in mind is ${date}. ${name} needs to be ready to travel by then.`,
      foster: `We are planning ${name}'s flight to the new family, and the date we have in mind is ${date}. We need to know that ${name} can leave you on that day.`,
    }[f.party];

    return {
      subject: f.reminder ? `A reminder: does ${date} work for ${name}'s flight?` : `Does ${date} work for ${name}'s flight?`,
      paragraphs: [
        `Hi ${emailName(f.first)},`,
        f.reminder ? `We wrote a few days ago and have not heard from you yet. ${intro}` : intro,
        "Please tell us with one tap whether that date works for you. If it does not, there is no problem: we will move the flight for this cat to a later date and be in touch.",
      ],
      button: { label: "Tell us if this date works", url: f.url },
      after: ["The link works for 2 weeks. If you have any questions, just reply to this email."],
    };
  },

  // How the adopter will collect the cat (Form E): the options of the adopter's country.
  collection: (f) => {
    const { name } = words(f.cat);
    const options = COLLECTION_OPTIONS[f.region] ?? [];

    return {
      subject: `How will you collect ${name}?`,
      paragraphs: [
        `Hi ${emailName(f.first)},`,
        `${name}'s flight is being planned, and we need to know how you would like to collect ${words(f.cat).him}. For your area there are ${options.length === 2 ? "two" : options.length} choices:`,
        list(options.map((option) => `${option.label}. ${option.detail}`)),
        "It takes a minute. Please choose the one that suits you best.",
      ],
      button: { label: "Choose how you will collect", url: f.url },
      after: ["The link works for 30 days. If none of the choices suits you, there is a box for a note, or just reply to this email."],
    };
  },

  // The settling-in guide, sent when the flight is booked.
  guide: (f) => {
    const { name, his } = words(f.cat);

    return {
      subject: `${name}'s flight is booked: settling in`,
      paragraphs: [
        `Hi ${emailName(f.first)},`,
        `Good news: ${name}'s flight is booked${f.flight.flightDate ? ` for ${longDate(f.flight.flightDate)}` : ""}. While you wait, here is a guide to the first weeks at home, so you know what to expect.`,
        ...SETTLING_IN,
        `We will keep you posted about ${his} journey, and you can reply to this email at any time.`,
      ],
    };
  },

  // The flight number and the tracker.
  details: (f) => {
    const { name } = words(f.cat);
    const collectionLabel = f.collection ? collectionOption(f.collection.region, f.collection.choice)?.label : null;

    return {
      subject: `${name}'s flight details`,
      paragraphs: [
        `Hi ${emailName(f.first)},`,
        `Here are ${name}'s flight details: ${flightLine(f.flight)}.`,
        f.flight.trackerUrl ? "You can follow the flight on the live tracker with the button below." : "We will send you a tracker link as soon as we have one.",
        ...(collectionLabel ? [`You chose: ${collectionLabel}`] : []),
        "We will email you again when the flight has left and when it has landed.",
      ],
      ...(f.flight.trackerUrl ? { button: { label: "Follow the flight", url: f.flight.trackerUrl } } : {}),
    };
  },

  departed: (f) => {
    const { name } = words(f.cat);

    return {
      subject: `${name} is on ${words(f.cat).his} way`,
      paragraphs: [
        `Hi ${emailName(f.first)},`,
        `${name} has left and is on ${words(f.cat).his} way to you: ${flightLine(f.flight)}.`,
        "We will email you as soon as the flight has landed and tell you what happens next.",
      ],
      ...(f.flight.trackerUrl ? { button: { label: "Follow the flight", url: f.flight.trackerUrl } } : {}),
    };
  },

  landed: (f) => {
    const { name, he } = words(f.cat);
    const collectionLabel = f.collection ? collectionOption(f.collection.region, f.collection.choice)?.label : null;

    return {
      subject: `${name} has landed`,
      paragraphs: [
        `Hi ${emailName(f.first)},`,
        `Wonderful news: ${name}'s flight has landed.`,
        collectionLabel ? `As you chose: ${collectionLabel}` : `We will be in touch about collecting ${name}.`,
        `Please remember that ${he === name ? name : he} will be tired and a little frightened after the journey. A quiet room and plenty of patience are the best welcome.`,
      ],
    };
  },

  // The briefing for the foster on flight day, with the tap that the cat was handed over.
  briefing: (f) => {
    const { name } = words(f.cat);
    const who = f.bringer ? BRINGER_LABEL[f.bringer] : null;

    return {
      subject: `${name}'s flight day: what happens`,
      paragraphs: [
        `Hi ${emailName(f.first)},`,
        `${name} is flying on ${longDate(f.flight.flightDate)}. Thank you for everything you have done to get ${words(f.cat).him} ready.`,
        "On the day, please: give a light meal a few hours before the journey, with water until you leave. Make sure the crate has a soft blanket that smells of home, and check the door is secure. Keep the passport and the documents with the crate.",
        who ? `Who brings ${name}: ${who.toLowerCase()}.` : `We will tell you who brings ${name} to the agent.`,
        "When the handover is done, please tap the button below, so we know the cat is safely on their way.",
      ],
      button: { label: "The cat has been handed over", url: f.url },
      after: ["If anything changes on the day, reply to this email or call us straight away."],
    };
  },

  // The reminder for the Rescue Partner about the countdown.
  countdown: (f) => {
    const { name } = words(f.cat);
    const when = f.days === 0 ? "today" : f.days === 1 ? "tomorrow" : `in ${f.days} days`;

    return {
      subject: `${name} flies ${when}: what is still needed`,
      paragraphs: [
        `Hi ${emailName(f.first)},`,
        `${name} flies on ${longDate(f.flight.flightDate)}, which is ${when}. These things still need doing:`,
        list(f.missing.map((item) => (item.detail ? `${item.label}: ${item.detail}` : item.label))),
      ],
      button: { label: "Open the countdown", url: f.url },
      after: ["If something is in the way, just reply to this email and we will help."],
    };
  },
};

export const FLIGHT_EMAIL_KINDS = Object.keys(BUILDERS);

// The subject, HTML and text of an email (also used to test the wording).
export function flightEmailContent(kind, fields, signedBy = null) {
  const build = BUILDERS[kind];

  if (!build) throw new Error(`Unknown flight email "${kind}".`);

  const body = build(fields);

  return { subject: body.subject, ...ibktEmail({ paragraphs: body.paragraphs, button: body.button ?? null, afterButton: body.after ?? [], signedBy }) };
}

// Sends one email. `target` is "application" (an adopter's email is filed on the application) or "cat".
export async function sendFlightEmail({ kind, to, fields, actor = null, applicationId = null, catId = null }) {
  const content = flightEmailContent(kind, fields, actor?.firstName ?? null);
  const target = applicationId ? applicationTarget(applicationId) : catTarget(catId ?? fields.cat.id);

  return sendOrLog(
    `flight_${kind}`,
    `Flight email (${kind})`,
    { to, subject: content.subject, text: content.text, html: content.html, fromName: actor?.firstName ?? null },
    { userName: emailName(fields.first), actorId: actor?.id, actorName: actor?.name, target },
  );
}
