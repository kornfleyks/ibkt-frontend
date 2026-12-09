import { CATS_STATUS_OPTIONS } from "./statuses/catsStatuses.js";

// Form B, the cat form (client's forms document, 21 Nov 2026, and the brief of
// 2 Dec 2026): one form for each cat that combines the Kitty Profile and the
// Cat Passport. The Rescue Partner fills it in from their login. The answers
// are written onto the cat's record while the cat is Intake, so the partner can
// save a draft, leave and come back. Shared by the app (draws the form) and the
// server (accepts and checks the answers).
//
// A field is { key, label, input, ... }:
//   key          the field of the cat record (server/cats.js CAT_FIELDS)
//   input        text | longText | date | select | radio | multi | list | confirm
//   options      the allowed answers of select, radio and multi
//   optionLabels what the form shows for an option, when it differs from the stored one
//   helper       a hint under the box
//   futureOk     a date may be in the future (a booking)
//   showIf       the field is shown only when this returns true for the answers
//   column       for a field with a new Monday column: { title, type } where type is
//                text, long_text, date or checkbox. The script
//                scripts/createCatProfileColumns.js makes the column from it. A field
//                without `column` uses a column the Cats board already had.
//   listing      the listing check needs it (constants/catReadiness.js)
//
// The answers of choices are kept as plain text in text columns (a multi choice
// as "a, b, c"), so the board needs no status or dropdown labels.

const S = CATS_STATUS_OPTIONS;
const YES_NO = [S.INDOOR_ONLY.YES, S.INDOOR_ONLY.NO];
const YES_NO_SOMETIMES = ["Yes", "No", "Sometimes"];
const YES_NO_PLANNED = [S.VACCINATED.YES, S.VACCINATED.NO, S.VACCINATED.PLANNED];

export const TRAITS = [
  "affectionate",
  "playful",
  "curious",
  "calm",
  "couch potato",
  "shy",
  "confident",
  "independent",
  "chatty",
  "cuddly",
  "energetic",
  "gentle",
  "nervous at first",
  "destructive",
  "aggressive",
];
export const REACTIONS = ["Friendly", "Cautious", "Fearful", "Submissive", "Tolerates", "Aggressive", "Essential", "Absolutely No", "Don't know"];

const text = (title) => ({ title, type: "text" });
const longText = (title) => ({ title, type: "long_text" });
const date = (title) => ({ title, type: "date" });

const reaction = (key, label, title) => ({ key, label, input: "select", options: REACTIONS, column: text(title) });

export const PROFILE_SECTIONS = [
  {
    id: "about",
    title: "About the cat",
    fields: [
      { key: "name", label: "Name", input: "text", required: true },
      { key: "gender", label: "Sex", input: "select", options: Object.values(S.GENDER) },
      { key: "dateOfBirth", label: "Date of birth", input: "date", helper: "If you only know roughly, give your best estimate and tick the box below." },
      { key: "dobEstimate", label: "This date of birth is an estimate", input: "confirm", column: { title: "Date of Birth Is Estimate", type: "checkbox" } },
      { key: "breed", label: "Breed", input: "list", optionsKey: "breed" },
      { key: "colour", label: "Colour", input: "list", optionsKey: "colour" },
      { key: "fosterLocation", label: "Where is the cat now? (city, country)", input: "text" },
      { key: "fosterContact", label: "Who is the cat with now? (you, or the foster's name)", input: "text" },
      {
        key: "dateIntoFoster",
        label: "The date the cat went into foster",
        input: "date",
        helper: "A cat can't be listed until it has been in foster for at least 3 months.",
      },
      { key: "rescueStory", label: "The cat's rescue story: where and how they were found", input: "longText", column: longText("Rescue Story") },
      {
        key: "filledInBy",
        label: "Who is filling this in? (rescuer, foster, or someone helping with the rehoming) and their name",
        input: "text",
        column: text("Form Filled In By"),
      },
    ],
  },
  {
    id: "medical",
    title: "Medical and passport",
    intro: "All of this is needed before the cat can be listed.",
    fields: [
      { key: "sterilized", label: "Neutered or spayed", input: "select", options: YES_NO_PLANNED, optionLabels: { Planned: "Booked" } },
      {
        key: "neuterBookedDate",
        label: "Date booked",
        input: "date",
        futureOk: true,
        showIf: (answers) => answers.sterilized === S.NEUTERED.PLANNED,
        column: date("Neuter Booked Date"),
      },
      { key: "vaccinated", label: "Vaccinated", input: "select", options: YES_NO_PLANNED },
      { key: "firstTricat", label: "First vaccination date", input: "date" },
      { key: "boosterTricat", label: "Booster date", input: "date" },
      { key: "rabiesVaccination", label: "Rabies vaccination date", input: "date" },
      { key: "felvStatus", label: "FeLV result", input: "select", options: Object.values(S.FELV_STATUS) },
      { key: "felvTestDate", label: "FeLV date tested", input: "date", column: date("FeLV Test Date") },
      { key: "fivStatus", label: "FIV result", input: "select", options: Object.values(S.FIV_STATUS) },
      { key: "fivTestDate", label: "FIV date tested", input: "date", column: date("FIV Test Date") },
      { key: "microchipNumber", label: "Microchip number", input: "text", helper: "Mia and the admins see it after you submit. Nobody else does." },
      { key: "microchipImplantDate", label: "Microchip implant date", input: "date" },
      { key: "lastDewormed", label: "Last dewormed", input: "date" },
      { key: "lastFleaTreatment", label: "Last flea treatment", input: "date", column: date("Last Flea Treatment") },
      {
        key: "dentalCheckDate",
        label: "Mouth and teeth checked by a vet: date of the check",
        input: "date",
        listing: true,
        column: date("Dental Check Date"),
      },
      { key: "dentalNotes", label: "Any dental issues found or treated", input: "longText", column: longText("Dental Notes") },
      { key: "medicalSummary", label: "Any other medical conditions, past or present", input: "longText" },
      { key: "medicationRequired", label: "Does the cat need any medication?", input: "select", options: YES_NO },
      {
        key: "medicationDetails",
        label: "What medication, and how often",
        input: "text",
        showIf: (answers) => answers.medicationRequired === S.MEDICATION_REQUIRED.YES,
        column: text("Medication Details"),
      },
      { key: "specialDiet", label: "Any special diet: what, and how often", input: "text", column: text("Special Diet") },
      {
        key: "passportStatus",
        label: "Passport status",
        input: "select",
        options: ["Complete", "In progress"],
        column: text("Passport Status (Partner)"),
      },
      { key: "passportToDo", label: "What is still to do for the passport", input: "longText", column: longText("Passport To Do") },
    ],
  },
  {
    id: "personality",
    title: "Personality and behaviour",
    intro: "All of this is needed before the cat can be listed.",
    fields: [
      { key: "personalityTraits", label: "Tick everything that describes them", input: "multi", options: TRAITS, column: text("Personality Traits") },
      { key: "energyLevel", label: "Energy level", input: "select", options: Object.values(S.ENERGY_LEVEL) },
      { key: "lapCat", label: "Lap cat?", input: "select", options: YES_NO_SOMETIMES },
      { key: "likesBeingHeld", label: "Likes being held?", input: "select", options: YES_NO_SOMETIMES, column: text("Likes Being Held") },
      { key: "likesBeingPickedUp", label: "Likes being picked up?", input: "select", options: YES_NO_SOMETIMES, column: text("Likes Being Picked Up") },
      { key: "playStyle", label: "How do they play?", input: "select", options: ["Gentle", "Somewhat rough", "Very rough", "Doesn't play"], column: text("Play Style") },
      { key: "favouriteToys", label: "Favourite toys", input: "text", column: text("Favourite Toys") },
      {
        key: "routine",
        label: "Their routine: where they sleep, when they're most active, favourite spots",
        input: "longText",
        listing: true,
        column: longText("Routine"),
      },
      { key: "foodType", label: "Food: type", input: "select", options: ["Wet", "Dry", "Both"], listing: true, column: text("Food Type") },
      { key: "foodDetails", label: "Food: brand, feeding times and favourite treats", input: "longText", column: longText("Food Details") },
      {
        key: "litterAlwaysUsed",
        label: "Litter: do they always use the tray?",
        input: "select",
        options: YES_NO_SOMETIMES,
        listing: true,
        column: text("Litter Always Used"),
      },
      { key: "litterType", label: "Type of litter", input: "select", options: ["Clumping", "Non-clumping", "Crystal", "Other"], column: text("Litter Type") },
      { key: "trayType", label: "Type of tray", input: "select", options: ["Open", "Covered", "Top-entry", "Self-cleaning"], column: text("Litter Tray Type") },
      { key: "trayDetails", label: "How many trays, and where they are", input: "text", column: text("Litter Trays") },
      {
        key: "withPeople",
        label: "How are they with people they know, with strangers, and with children (ages)?",
        input: "longText",
        column: longText("Behaviour With People"),
      },
      { ...reaction("reactionChildren", "With children", "Reaction To Children"), helper: "Quick ticks. Choose the one that fits best." },
      reaction("reactionStrangers", "With strangers", "Reaction To Strangers"),
      reaction("reactionOtherCats", "With other cats", "Reaction To Other Cats"),
      reaction("reactionDogs", "With dogs", "Reaction To Dogs"),
      reaction("reactionIndoors", "Indoors", "Reaction Indoors"),
      reaction("reactionOutdoors", "Outdoors", "Reaction Outdoors"),
      reaction("reactionLoudNoises", "With loud noises", "Reaction To Loud Noises"),
      {
        key: "withCatsAndDogs",
        label: "How are they with other cats and dogs, and how many have they lived with?",
        input: "longText",
        column: longText("Behaviour With Cats And Dogs"),
      },
      {
        key: "currentHousehold",
        label: "Their current household: quiet, active or noisy, and any other animals in the home now",
        input: "text",
        column: text("Current Household"),
      },
      {
        key: "biteHistory",
        label: "Have they ever bitten or scratched someone? What happened, and did it break the skin?",
        input: "longText",
        listing: true,
        helper: "If never, write No.",
        column: longText("Bite History"),
      },
      { key: "fears", label: "Anything that frightens or stresses them", input: "longText", listing: true, helper: "If nothing, write None.", column: longText("Fears") },
      { key: "bestQuality", label: "Their best quality", input: "text", listing: true, column: text("Best Quality") },
      {
        key: "personalitySummary",
        label: "Describe them in your own words: how they are with people and animals",
        input: "longText",
        listing: true,
      },
      {
        key: "honestNote",
        label: "Something an adopter should know, honestly (it helps us find the right home)",
        input: "longText",
        column: longText("Honest Note"),
      },
      {
        key: "indoorOnly",
        label: "Indoor only, or safe outdoor access?",
        input: "select",
        options: YES_NO,
        optionLabels: { Yes: "Indoor only", No: "Safe outdoor access" },
      },
      { key: "indoorReason", label: "Why", input: "text", column: text("Indoor Or Outdoor Reason") },
      {
        key: "idealHome",
        label: "Their ideal home: the kind of people, a quiet or busy household, children or not, other pets or an only cat, indoor or with safe outdoor space, and anything a home must have",
        input: "longText",
        listing: true,
        column: longText("Ideal Home"),
      },
    ],
  },
];

// Who confirmed the form and when. Set by "Submit", never by a draft.
export const SUBMISSION_FIELDS = [
  { key: "formConfirmedBy", column: text("Form Confirmed By") },
  { key: "formSubmittedAt", column: date("Form Submitted") },
];

export const PROFILE_FIELDS = PROFILE_SECTIONS.flatMap((section) => section.fields);
export const PROFILE_KEYS = PROFILE_FIELDS.map((field) => field.key);

// Every field that needs a new column on the Cats board, with the key it has on the cat.
export const NEW_PROFILE_COLUMNS = [...PROFILE_FIELDS, ...SUBMISSION_FIELDS].filter((field) => field.column);

// A multi answer is a list in the form and "a, b" on the cat.
export const splitMulti = (value) => (Array.isArray(value) ? value : String(value ?? "").split(", ").filter(Boolean));

export const MAX_SHORT = 255;
export const MAX_LONG = 4000;

const TEXT_INPUTS = ["text", "select", "radio", "list", "multi"];

// The first problem with the answer `value` to `field`, or null. An empty answer
// is fine here (a draft can be unfinished). Multi answers are an array.
export function profileValueError(field, value) {
  if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)) return null;

  if (field.input === "confirm") return typeof value === "boolean" ? null : "Tick or untick the box.";

  if (field.input === "multi") {
    const picked = Array.isArray(value) ? value : String(value).split(", ");

    return picked.every((item) => field.options.includes(item)) ? null : "Choose from the list.";
  }

  if (typeof value !== "string") return "This must be text.";

  if (field.input === "date") {
    const parsed = new Date(`${value}T00:00:00Z`);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return "Enter a real date.";
    if (!field.futureOk && parsed > new Date()) return "This date can't be in the future.";

    return null;
  }

  if ((field.input === "select" || field.input === "radio") && !field.options.includes(value)) return "Choose from the list.";

  const max = field.input === "longText" ? MAX_LONG : MAX_SHORT;

  if (TEXT_INPUTS.includes(field.input) || field.input === "longText") return value.length > max ? `Keep this under ${max} characters.` : null;

  return null;
}

// How a quick tick about a kind of company answers the older Friendly questions
// of the cat record, which the listing check and the adverts use. "Don't know"
// stays Unknown, so it counts as missing.
const FRIENDLY_OF = {
  Friendly: "Yes",
  Essential: "Yes",
  "Absolutely No": "No",
  Tolerates: "Sometimes",
  Cautious: "No",
  Fearful: "No",
  Submissive: "No",
  Aggressive: "No",
  "Don't know": "Unknown",
};

export const FRIENDLY_FROM_REACTION = {
  reactionChildren: "childFriendly",
  reactionOtherCats: "catFriendly",
  reactionDogs: "dogFriendly",
};

export const friendlyOf = (reactionAnswer) => FRIENDLY_OF[reactionAnswer] ?? null;
