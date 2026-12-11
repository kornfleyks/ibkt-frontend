// Adopter Form 2: Adoption details and references, after Call 2 (client forms document, 2 Dec 2026), and
// the reference check each referee fills in. Form 2 asks only what is new: nothing from Form 1 is asked
// again, because those answers are already on the application. It shows the name and email (from the
// application, read only) and one box for anything that has changed. This is the UK version. UAE
// applicants get the UAE Adoption Form & Agreement instead (uaeAdoptionForm.js).
//
// Both are opened from an emailed link with a code (server/applicantFlow/publicRoutes.js), not from a
// public address, so the answers always belong to the right application. The wording is a draft until
// Mia approves it. Rules of the forms document: licensing is registering the microchip on a DEFRA-approved
// database, housebreaking is litter tray accidents, vacation is holiday.

import { adopterPrivacyTick, REFEREE_PRIVACY_TICK } from "./privacyTick.js";

export const FORM2_WORDING_VERSION = "2026-12-05-draft-1";

const YES_NO = ["Yes", "No"];
const RELATIONSHIPS = ["Friend", "Colleague", "Neighbour", "Relative", "Other"];

// The ID types the forms document names.
export const ID_TYPES = ["Passport", "Driving licence", "Emirates ID", "National ID card"];

const referee = (slot, required) => [
  {
    key: `referee${slot}Name`,
    type: "text",
    label: `Reference ${slot}: full name`,
    required,
  },
  {
    key: `referee${slot}Relationship`,
    type: "select",
    label: `Reference ${slot}: how do they know you?`,
    options: RELATIONSHIPS,
    required,
  },
  { key: `referee${slot}Email`, type: "email", label: `Reference ${slot}: email`, required },
  { key: `referee${slot}Phone`, type: "phone", label: `Reference ${slot}: phone` },
];

export const FORM2_PAGES = [
  {
    title: "Your details",
    questions: [
      {
        key: "changesNote",
        type: "note",
        label: "We already have your answers from the first form, so we only ask for what is new. Your name and email are shown above, so we match this form to the right application.",
      },
      {
        key: "changes",
        type: "textarea",
        label: "Has anything changed since your first form?",
        subLabel: "For example a new address or a new phone number. Leave blank if not.",
      },
    ],
  },
  {
    title: "Proof of who you are",
    questions: [
      {
        key: "idNote",
        type: "note",
        label: "Only the IBKT adoption team can see these documents.",
      },
      { key: "idType", type: "select", label: "Which photo ID are you sending?", options: ID_TYPES, required: true },
      { key: "idFront", type: "file", label: "Photo ID, front", required: true },
      { key: "idBack", type: "file", label: "Photo ID, back (if it has two sides)" },
      { key: "proofOfAddress", type: "file", label: "Proof of address", subLabel: "For example a recent utility bill or bank statement.", required: true },
      {
        key: "landlordPermission",
        type: "file",
        label: "Written permission from your landlord to keep a cat",
        subLabel: "For example an email or a letter from your landlord or letting agent.",
        required: true,
        // "isRenter" is not asked: the server sets it from the first form's answer (publicRoutes.js saveForm2).
        showIf: (answers) => answers.isRenter === true,
      },
    ],
  },
  {
    title: "Responsibility and emergencies",
    questions: [
      {
        key: "chiefOwnerConfirmed",
        type: "radio",
        label: "Is the person with chief responsibility for the cat the one you named on the first form?",
        options: YES_NO,
        required: true,
      },
      { key: "chiefOwnerNote", type: "text", label: "Who will it be, then?", showIf: (answers) => answers.chiefOwnerConfirmed === "No" },
      { key: "employer", type: "text", label: "Employer of the chief owner (name only)", required: true },
      { key: "emergencyName", type: "text", label: "Emergency contact: name", required: true },
      { key: "emergencyRelationship", type: "text", label: "Emergency contact: relationship to you", required: true },
      { key: "emergencyPhone", type: "phone", label: "Emergency contact: phone", required: true },
    ],
  },
  {
    title: "Vet, insurance and costs",
    questions: [
      { key: "vetPractice", type: "text", label: "Your current or most recent vet: practice name", subLabel: "If you have never had a pet, type N/A.", required: true },
      { key: "vetPhone", type: "phone", label: "The vet practice's phone number" },
      {
        key: "vetPermission",
        type: "confirm",
        label: "I have asked my vet to release information about my pets to IBKT.",
        mustBeYes: true,
        mustBeYesMessage: "Please ask your vet, then tick this.",
        showIf: (answers) => !/^n\/?a$/i.test(String(answers.vetPractice ?? "").trim()),
      },
      {
        key: "insurance",
        type: "radio",
        label: "IBKT requires pet insurance for the cat. Will you have it?",
        options: YES_NO,
        required: true,
      },
      { key: "insuranceProvider", type: "text", label: "Which provider, if you know?", showIf: (answers) => answers.insurance === "Yes" },
      {
        key: "canAfford",
        type: "radio",
        label: "Can you afford the adoption fee and the ongoing costs: vet care, monthly flea and tick treatment, and keeping the microchip registered to you on a DEFRA-approved database?",
        options: YES_NO,
        required: true,
      },
    ],
  },
  {
    title: "Your home and the cat",
    questions: [
      { key: "eatSleep", type: "textarea", label: "Where will the cat eat and sleep?", required: true },
      { key: "holidayPlans", type: "textarea", label: "What are your plans for the cat when you go on holiday?", required: true },
      { key: "problemsPlan", type: "textarea", label: "How would you handle litter tray accidents or scratching problems?", required: true },
      {
        key: "declaw",
        type: "radio",
        label: "Will you ever declaw the cat?",
        subLabel: "We can only adopt to people who will not.",
        options: ["No", "Yes", "Maybe"],
        required: true,
      },
      {
        key: "crueltyCharge",
        type: "radio",
        label: "Have you, or anyone in your household, ever been charged with cruelty to animals or neglect?",
        options: YES_NO,
        required: true,
      },
      { key: "crueltyDetails", type: "textarea", label: "Please tell us more.", required: true, showIf: (answers) => answers.crueltyCharge === "Yes" },
      {
        key: "homeChecks",
        type: "confirm",
        label: "I agree to home checks, including visits by a local IBKT representative, and to check-ins for the life of the cat.",
        mustBeYes: true,
        mustBeYesMessage: "Tick this to send your details.",
      },
      adopterPrivacyTick({ mustBeYesMessage: "Tick this to send your details." }),
    ],
  },
  {
    title: "References",
    questions: [
      {
        key: "referencesNote",
        type: "note",
        label: "Please give three people who can speak for you as a cat owner. No more than one can be a relative. We email them as soon as you send this form.",
      },
      ...referee(1, true),
      ...referee(2, true),
      ...referee(3, true),
      {
        key: "nearestAirports",
        type: "checkbox",
        label: "Your two nearest airports (only if the cat is travelling from overseas)",
        options: ["London Heathrow", "London Gatwick", "Manchester", "Edinburgh", "Glasgow", "Paris", "Amsterdam", "Frankfurt", "Other"],
      },
      { key: "nearestAirportsOther", type: "text", label: "Other airport", showIf: (answers) => (answers.nearestAirports ?? []).includes("Other") },
      { key: "anythingElse", type: "textarea", label: "Is there anything else we should know?" },
    ],
  },
];

// Problems that depend on more than one answer: { key: message }.
export function form2ExtraErrors(answers) {
  const errors = {};

  if (answers.declaw && answers.declaw !== "No") errors.declaw = "We can only adopt to people who will not declaw.";

  const relatives = [1, 2, 3].filter((slot) => answers[`referee${slot}Relationship`] === "Relative");

  if (relatives.length > 1) for (const slot of relatives) errors[`referee${slot}Relationship`] = "No more than one reference can be a relative.";

  const emails = [1, 2, 3].map((slot) => String(answers[`referee${slot}Email`] ?? "").trim().toLowerCase()).filter(Boolean);

  if (new Set(emails).size < emails.length) errors.referee2Email = "Each reference needs their own email address.";

  const own = String(answers.ownEmail ?? "").trim().toLowerCase();

  if (own && emails.includes(own)) errors.referee1Email = "A reference can't use your own email address.";

  return errors;
}

export const FORM2 = {
  key: "details",
  title: "Your adoption details",
  heading: "Your adoption details",
  submitLabel: "Send my details",
  successMessage:
    "Thank you! We have your details. We are emailing your three references now. When they have replied, one of our volunteers will be in touch.",
  pages: FORM2_PAGES,
  extraErrors: form2ExtraErrors,
};

// The reference each referee gives, from the emailed link. The applicant's name and the referee's name and
// email come from the link, so they are not asked. Mia's changes to the Jotform questions: one plain question
// on financial means, no signature (the tick below is the confirmation), and "Can we call you?" is kept.
export const REFEREE_PAGES = [
  {
    title: "About you and the applicant",
    questions: [
      { key: "howLongKnown", type: "text", label: "How long have you known the applicant, and in what way (personal or professional)?", required: true },
      { key: "responsible", type: "textarea", label: "Would you say the applicant is a responsible person? Please give a reason.", required: true },
      {
        key: "financialMeans",
        type: "textarea",
        label: "As far as you know, could the applicant afford the costs of caring for a cat, such as food and vet care?",
        required: true,
      },
      {
        key: "interactionWithAnimals",
        type: "textarea",
        label: "Have you seen the applicant with animals? How would you describe it?",
        required: true,
      },
      { key: "currentPets", type: "textarea", label: "Do they have pets now, or have they had pets before? Do you know where those pets are now?" },
      { key: "petTreatment", type: "textarea", label: "If so, how are or were the pets treated at home?" },
      { key: "healthIssues", type: "textarea", label: "Are you aware of any health issue that could affect their ability to look after a pet?", required: true },
      { key: "travel", type: "text", label: "Does the applicant travel often? If so, how often?" },
      { key: "homeAndRoutine", type: "textarea", label: "As far as you know, what are their home and routine like, and how many hours a day are they likely to be out?", required: true },
      { key: "opinion", type: "textarea", label: "What is your opinion of the applicant as a cat owner?", required: true },
      { key: "notRightTime", type: "textarea", label: "Is there any reason why now would not be the right time for them to adopt?", required: true },
      { key: "criminalHistory", type: "radio", label: "Are you aware of any criminal history of the applicant?", options: YES_NO, required: true },
      { key: "otherFactors", type: "textarea", label: "Is there anything else we should know in making our decision?" },
    ],
  },
  {
    title: "Finishing up",
    questions: [
      { key: "refereePhone", type: "phone", label: "Your phone number (optional)" },
      { key: "canCall", type: "radio", label: "Can we call you if we have a question?", options: YES_NO, required: true },
      {
        key: "confirm",
        type: "confirm",
        label: "I confirm that my answers are honest and may be shared with the IBKT adoption team, who use them only to decide this application.",
        mustBeYes: true,
        mustBeYesMessage: "Tick this to send your reference.",
      },
      REFEREE_PRIVACY_TICK,
    ],
  },
];

export const REFEREE = {
  key: "reference",
  title: "A reference",
  heading: "Reference for a cat adopter",
  submitLabel: "Send my reference",
  successMessage: "Thank you. Your reference has been sent to Itty Bitty Kitty Tails.",
  pages: REFEREE_PAGES,
};

export const FORM2_QUESTIONS = FORM2_PAGES.flatMap((page) => page.questions);
export const REFEREE_QUESTIONS = REFEREE_PAGES.flatMap((page) => page.questions);
