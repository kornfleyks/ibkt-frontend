// Form C, the check-in about a listed cat (the client's forms document, 21 Nov 2026,
// and the brief of 2 Dec 2026). Sent to the Rescue Partner every 2 weeks for a cat
// under 7 months and every month for an older cat, and on demand with "Send an
// update". The partner can forward the link to the foster. The answers wait for Mia
// (docs/cat-checkins.md). Shared by the app (draws the form) and the server (checks the answers).

// Cats younger than this get a check-in more often.
export const YOUNG_CAT_MONTHS = 7;
export const YOUNG_CAT_DAYS = 14;
export const OLDER_CAT_DAYS = 30;
// Unanswered: reminders after these many days, then Mia is told.
export const REMINDER_DAYS = [3, 6];
export const FLAG_MIA_DAYS = 9;
// A check-in link works for this long.
export const CHECKIN_LINK_DAYS = 21;

export const STILL_WITH = {
  YES: "Yes",
  ELSEWHERE: "Adopted or rehomed elsewhere",
  OTHER: "Other",
};

export const MAX_TEXT = 4000;

// The questions, in order. key is the key of the answer.
export const CHECKIN_QUESTIONS = [
  { key: "stillWith", input: "choice", options: Object.values(STILL_WITH), required: true },
  { key: "otherText", input: "text", label: "Please explain", showIf: (answers) => answers.stillWith === STILL_WITH.OTHER, required: true },
  { key: "howDoing", input: "longText", label: (cat, plural) => `How ${plural ? "are" : "is"} ${cat} doing?` },
  { key: "health", input: "longText", label: "Any health changes or vet visits since the last update?" },
  { key: "behaviour", input: "longText", label: "Any changes in behaviour, good or bad?" },
  { key: "anythingElse", input: "longText", label: "Anything else we should know?" },
];

// { key: message } for every problem with `answers`.
export function checkInErrors(answers) {
  const errors = {};

  if (!Object.values(STILL_WITH).includes(answers.stillWith)) errors.stillWith = "Choose one.";

  for (const question of CHECKIN_QUESTIONS) {
    const value = answers[question.key];

    if (question.showIf && !question.showIf(answers)) continue;
    if (question.required && !String(value ?? "").trim()) errors[question.key] = question.key === "stillWith" ? "Choose one." : "This is needed.";
    if (value !== undefined && value !== null && typeof value !== "string") errors[question.key] = "This must be text.";
    if (typeof value === "string" && value.length > MAX_TEXT) errors[question.key] = `Keep this under ${MAX_TEXT} characters.`;
  }

  return errors;
}

// An answer that only says there is nothing to report ("None", "No", "N/A", "Nothing new"), which is not news.
const NO_NEWS = /^(none|no|nope|nil|n\/a|na|nothing|not really|no news|nothing new|nothing to report|no changes?|none so far|nothing so far|no health (changes?|issues?|problems?)|no vet visits?)[\s.!]*$/i;

export function hasNews(value) {
  const text = String(value ?? "").trim();

  return text !== "" && !NO_NEWS.test(text);
}

// The questions whose answer is dropped when it only says there is nothing to report.
const NEWS_KEYS = ["health", "behaviour", "anythingElse"];

// The answers as stored: only the form's own keys, text trimmed, the explanation kept only when it applies, and "None" kept out of
// the questions about news.
export function cleanCheckInAnswers(answers) {
  const clean = {};

  for (const question of CHECKIN_QUESTIONS) {
    const value = answers[question.key];

    if (typeof value === "string" && value.trim() && (!question.showIf || question.showIf(answers)) && (!NEWS_KEYS.includes(question.key) || hasNews(value))) clean[question.key] = value.trim();
  }

  return clean;
}

// An answer that Mia must hear about at once: the cat is no longer with the partner, or
// there is health news.
export function isUrgent(answers) {
  return answers.stillWith !== STILL_WITH.YES || hasNews(answers.health);
}
