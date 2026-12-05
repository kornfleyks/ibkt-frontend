import { CATS } from "../../src/constants/boards/cats.js";
import { InputError, optionLabels } from "../database/boardRecords.js";
import { PROFILE_FIELDS, profileValueError, friendlyOf, FRIENDLY_FROM_REACTION } from "../../src/constants/catProfile.js";

// Form B, the cat form, on the server (docs/cat-form.md): turns the answers a
// Rescue Partner saves into changes of the cat record, and the cat record into
// the answers the form shows. The answers are checked with the same rules the
// form uses (constants/catProfile.js).

const C = CATS.COLUMNS;
const BY_KEY = Object.fromEntries(PROFILE_FIELDS.map((field) => [field.key, field]));
const NAME_MAX = 255;
// A breed or colour typed by a partner: plain words only.
const TYPED_MAX = 60;
const TYPED_PATTERN = /^[\p{L}\p{N} '()\-/]+$/u;
const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;

// The cat's value of a field as the form shows it. "Medication required" is read as a
// yes or no on the cat, so its text is used.
const valueOf = (cat, key) => (key === "medicationRequired" ? cat.medicationRequiredText : cat[key]);

// The values of the cat that the form shows: only the form's own fields. An
// answer that is not one of the options (the board says "N/A" for a field that
// was never filled in) shows as empty.
export function profileValues(cat) {
  const values = {};

  for (const field of PROFILE_FIELDS) {
    const value = valueOf(cat, field.key);

    if (field.input === "confirm") values[field.key] = value === true;
    else if (field.input === "select" || field.input === "radio") values[field.key] = field.options.includes(value) ? value : "";
    else if (field.input === "list") values[field.key] = value === "N/A" ? "" : (value ?? "");
    else values[field.key] = value === "N/A" ? "" : (value ?? "");
  }

  return values;
}

// The cat's age in years (one decimal) from the date of birth, as the board's Age column holds it.
function ageFrom(dateOfBirth, now = Date.now()) {
  return Math.max(0, Math.round(((now - new Date(`${dateOfBirth}T00:00:00Z`).getTime()) / YEAR_MS) * 10) / 10);
}

// The changes for the answers in `body`, checked. `body` holds only the form's
// fields, and an empty answer clears the field. Answers that other fields are
// worked out from do that here: the age from the date of birth, and the
// Friendly answers from the quick ticks about children, other cats and dogs.
// Resolves to the changes to give changeCat, which may be empty.
export async function profileChanges(body, cat, { forbid = [] } = {}) {
  const changes = {};

  for (const [key, value] of Object.entries(body ?? {})) {
    if (forbid.includes(key)) throw new InputError(`"${key}" can't be changed here.`);

    if (key === "name") {
      if (typeof value !== "string" || !value.trim()) throw new InputError("The cat needs a name.");
      if (value.trim().length > NAME_MAX) throw new InputError(`The name must be under ${NAME_MAX} characters.`);

      if (value.trim() !== cat.name) changes.name = value.trim();
      continue;
    }

    const field = Object.hasOwn(BY_KEY, key) ? BY_KEY[key] : undefined;

    if (!field) throw new InputError(`"${key}" can't be changed in this form.`);

    const problem = profileValueError(field, value);

    if (problem) throw new InputError(`${field.label}: ${problem}`);

    const empty = value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);

    if (field.input === "confirm") {
      changes[key] = value === true;
    } else if (field.input === "list") {
      // What the partner picked, or typed when it is not on the list (client, 2 Dec
      // 2026: keep what the partner types). A typed value joins the list like one
      // typed by staff, so it is kept short and plain, and it is matched to an
      // existing entry whatever its capitals.
      if (empty) {
        changes[key] = null;
      } else {
        const typed = value.replace(/\s+/g, " ").trim();

        if (typed.length > TYPED_MAX || !TYPED_PATTERN.test(typed)) {
          throw new InputError(`${field.label}: use up to ${TYPED_MAX} letters, numbers, spaces and - ' ( ) / only.`);
        }

        const known = (await optionLabels("cats", key === "breed" ? C.BREED : C.COLOUR)).find((label) => label.toLowerCase() === typed.toLowerCase());

        changes[key] = known ?? typed;
      }
    } else if (field.input === "multi") {
      changes[key] = empty ? null : [].concat(value).join(", ");
    } else {
      changes[key] = empty ? null : value;
    }
  }

  for (const [reactionKey, friendlyKey] of Object.entries(FRIENDLY_FROM_REACTION)) {
    const friendly = changes[reactionKey] ? friendlyOf(changes[reactionKey]) : null;

    if (friendly) changes[friendlyKey] = friendly;
  }

  // Only what actually differs from the cat now, so a save of an unchanged form writes nothing.
  const differing = Object.fromEntries(Object.entries(changes).filter(([key, value]) => !sameAnswer(valueOf(cat, key), value)));

  // A new date of birth gives a new age. An unchanged one leaves the age alone.
  if (typeof differing.dateOfBirth === "string") differing.age = ageFrom(differing.dateOfBirth);

  return differing;
}

// The board shows "N/A", "Unknown" or "" for an answer nobody gave, so an empty answer matches them.
const NOT_ANSWERED = ["", null, undefined, "N/A", "Unknown"];

function sameAnswer(current, next) {
  if (next === null) return NOT_ANSWERED.includes(current);

  return String(current) === String(next);
}
