// The going-home side of an adoption (client brief, 30 Nov 2026, section 4): the rescuer checklist that is due 2 weeks
// before the flight, crate training, and the going-home list (Form D of the forms document). Shared by the server (what is
// checked, what is sent) and the screens. docs/going-home.md.

// The checklist is due this many days before the flight.
export const CHECKLIST_DUE_DAYS_BEFORE_FLIGHT = 14;

// The going-home list: where it is.
export const LIST_STATUS = {
  NOT_STARTED: "not_started",
  WITH_FOSTER: "with_foster",
  FOSTER_DONE: "foster_done",
  RESCUER_CONFIRMED: "rescuer_confirmed",
  SENT: "sent",
};

export const LIST_STATUS_LABEL = {
  [LIST_STATUS.NOT_STARTED]: "Not started",
  [LIST_STATUS.WITH_FOSTER]: "With the foster",
  [LIST_STATUS.FOSTER_DONE]: "Filled in by the foster, waiting for the Rescue Partner",
  [LIST_STATUS.RESCUER_CONFIRMED]: "Confirmed by the rescuer, waiting for IBKT",
  [LIST_STATUS.SENT]: "Sent to the adopter",
};

// The questions of Form D, in the forms document's words. They become the adopter's shopping list, so the answers should
// be things the adopter can buy or do. `required` ones must be answered before the foster can send it.
export const LIST_QUESTIONS = [
  { key: "food", type: "textarea", label: "Food", subLabel: "The brand, wet or dry, how much, and feeding times.", required: true },
  { key: "treats", type: "textarea", label: "Favourite treats" },
  { key: "litter", type: "textarea", label: "Litter", subLabel: "The type and brand, and whether they use a covered or an open tray.", required: true },
  { key: "toys", type: "textarea", label: "Favourite toys and games" },
  { key: "sleeps", type: "textarea", label: "Where they like to sleep", subLabel: "A bed, a box, somewhere high up.", required: true },
  { key: "routine", type: "textarea", label: "Their daily routine" },
  { key: "likes", type: "textarea", label: "Things they love, and things they do not" },
  { key: "scratching", type: "textarea", label: "Scratching", subLabel: "A post or a pad, upright or flat." },
  { key: "settle", type: "textarea", label: "Anything that helps them settle", subLabel: "A blanket that smells of home goes with them in the crate." },
];

export const LIST_QUESTIONS_BY_KEY = Object.fromEntries(LIST_QUESTIONS.map((question) => [question.key, question]));

export const LIST_ANSWER_MAX = 1500;

// The foster's form, in the shape the public form page draws (src/pages/PublicForm).
export const GOING_HOME_FORM = {
  key: "going-home",
  title: "Going-home list",
  heading: "Going-home list",
  submitLabel: "Send the list",
  successMessage: "Thank you! The list has gone to the Rescue Partner, who will check it. It helps the new family settle the cat in on the first day.",
  pages: [{ title: "About the cat", questions: LIST_QUESTIONS }],
  questions: LIST_QUESTIONS,
};

// The answers that are missing: [{ key, label }] for each required question without text.
export function missingListAnswers(answers) {
  return LIST_QUESTIONS.filter((question) => question.required && !String(answers?.[question.key] ?? "").trim()).map(({ key, label }) => ({ key, label }));
}

// The crate training guidance shown with the checklist (4.4). The wording is a draft until Mia approves it.
export const CRATE_TRAINING_GUIDANCE = [
  "Start crate training as soon as the adoption is confirmed, so the flight is not the first time the cat is in a crate.",
  "Leave the travel crate open in the room where the cat spends most time, with a blanket that smells of home inside.",
  "Put treats and meals in or near the crate, and let the cat go in and out freely.",
  "Once the cat is happy to go in, close the door for a minute at a time and build up slowly.",
];
