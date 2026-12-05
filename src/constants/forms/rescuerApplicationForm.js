// The "Become a Rescue Partner" form (docs/rescuer-onboarding.md): the public
// page a new partner fills in after signing the agreement, and what the server
// checks. The wording is a draft until the client approves the forms document
// (Form A). Questions use the same shape as the Pre-Adoption
// Form (constants/forms/preAdoptionForm.js), so the same question component
// draws them and the same checks run.
//
// Bump WORDING_VERSION whenever any wording below changes: it is saved with
// each application, so a later change never rewrites what someone agreed to.

import { questionError } from "./preAdoptionForm.js";

export const RESCUER_FORM_ID = "rescuer-application";
export const WORDING_VERSION = "2026-12-02-draft-3";

export const CONTACT_METHODS = ["Email", "WhatsApp", "Phone"];
export const FOSTERS_OPTIONS = ["Yes", "No", "Sometimes"];

export const RESCUER_PAGES = [
  {
    title: "About you",
    questions: [
      { key: "firstName", type: "text", label: "First name", required: true },
      { key: "lastName", type: "text", label: "Last name", required: true },
      { key: "email", type: "email", label: "Email", required: true },
      { key: "phone", type: "phone", label: "Phone", required: true },
      { key: "whatsapp", type: "text", label: "WhatsApp number", subLabel: "Leave blank if it is the same as your phone number" },
      { key: "country", type: "text", label: "Country", required: true },
      { key: "city", type: "text", label: "City", required: true },
      { key: "contactMethod", type: "select", label: "Preferred contact method", options: CONTACT_METHODS, required: true },
    ],
  },
  {
    title: "Your rescue work",
    questions: [
      { key: "fosters", type: "radio", label: "Do you have fosters for your cats?", options: FOSTERS_OPTIONS, required: true },
      {
        key: "catsDescription",
        type: "textarea",
        label: "A little about your rescue work",
        subLabel: "Where the cats come from, and how long you've been rescuing",
      },
      {
        key: "groupName",
        type: "text",
        label: "If you work with a group or organisation, what is its name?",
        subLabel: "Leave blank if you work on your own",
      },
      { key: "howHeard", type: "text", label: "How did you hear about Itty Bitty Kitty Tails?" },
      { key: "notes", type: "textarea", label: "Anything else we should know?" },
    ],
  },
  {
    // The partner signs the agreement once, on its own page (rescuerAgreement/),
    // so this page only asks for one tick (client, 2 Dec 2026).
    title: "Confirm",
    questions: [
      {
        key: "privacyNote",
        type: "note",
        label:
          "We use the details you give here only to run our partnership with you. We keep them private, share them only with the IBKT team, and you can ask us to see or delete them at any time by writing to info@ittybittykittytails.com.",
      },
      {
        key: "declaration",
        type: "confirm",
        label: "Everything I've told you is accurate",
        mustBeYes: true,
        mustBeYesMessage: "Tick this to send your form.",
      },
    ],
  },
];

export const RESCUER_QUESTIONS = RESCUER_PAGES.flatMap((page) => page.questions);

const MAX_LENGTH = 2000;

// { key: message } for every problem with `answers`. The generic checks
// plus what is specific to this form: a phone number is required, every
// statement must be answered Yes, and text is capped.
export function rescuerAnswersErrors(answers) {
  const errors = {};

  for (const question of RESCUER_QUESTIONS) {
    let error = questionError(question, answers);
    const value = answers[question.key];

    if (!error && question.type === "phone" && question.required && !String(value?.number ?? "").trim()) {
      error = "Enter your phone number.";
    }

    if (!error && question.mustBeYes && value !== "Yes") {
      error = question.mustBeYesMessage ?? "You need to answer Yes to apply.";
    }

    if (!error && typeof value === "string" && value.length > MAX_LENGTH) {
      error = `Keep this under ${MAX_LENGTH} characters.`;
    }

    if (error) errors[question.key] = error;
  }

  return errors;
}

// The answers as stored: only the form's own keys, strings trimmed.
export function cleanRescuerAnswers(answers) {
  const clean = {};

  for (const question of RESCUER_QUESTIONS) {
    if (question.type === "note") continue;

    const value = answers[question.key];

    if (question.type === "phone") {
      clean[question.key] = { country: String(value?.country ?? "").trim(), number: String(value?.number ?? "").trim() };
    } else if (typeof value === "string") {
      clean[question.key] = value.trim();
    }
  }

  return clean;
}
