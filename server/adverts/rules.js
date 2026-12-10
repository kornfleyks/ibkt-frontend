// What can be checked about an advert without asking Claude (docs/cat-adverts.md): the
// facts line built from the cat's record, and the rules of Mia's instructions that are
// plain to test. Everything here is pure, so it is tested without the database.

import { CATS_STATUS_OPTIONS } from "../../src/constants/statuses/catsStatuses.js";

export const FRONT_WINDOW_MIN_WORDS = 60;
export const FRONT_WINDOW_MAX_WORDS = 80;
const PROFILE_WARN_MIN_WORDS = 150;
const PROFILE_WARN_MAX_WORDS = 450;
export const AVAILABILITY_LINE = "Available for adoption anywhere in the UK";

const text = (value) => String(value ?? "").trim();

export function wordCount(value) {
  return text(value).split(/\s+/).filter(Boolean).length;
}

// A microchip number that is really one (not "N/A", "none", "-" or the hidden marker).
const isChip = (value) => !["", "n/a", "none", "no", "-", "hidden"].includes(text(value).toLowerCase());

function ageText(cat, now) {
  if (/^\d{4}-\d{2}-\d{2}/.test(text(cat.dateOfBirth))) {
    const born = new Date(`${cat.dateOfBirth.slice(0, 10)}T00:00:00Z`);
    const months = Math.max(0, (now.getUTCFullYear() - born.getUTCFullYear()) * 12 + (now.getUTCMonth() - born.getUTCMonth()) - (now.getUTCDate() < born.getUTCDate() ? 1 : 0));

    if (months < 24) return `${months} ${months === 1 ? "month" : "months"} old`;

    const years = Math.floor(months / 12);

    return `${years} years old`;
  }

  const age = Number(cat.age);

  return Number.isFinite(age) && age > 0 ? `${Number.isInteger(age) ? age : age.toFixed(1)} years old` : "Age to confirm";
}

// The line under the headline of the full profile (the template): age, sex, vaccination,
// neutering, microchip, FIV and FeLV. It is made from the record, never by Claude, so nothing
// in it is assumed: what is not recorded reads "to confirm", never "no".
export function factsLine(cat, now = new Date()) {
  const sex = ["Male", "Female"].includes(cat.gender) ? cat.gender : "Sex to confirm";
  const vaccination = cat.vaccinated === "Yes" ? "Vaccinated" : cat.vaccinated === "Planned" ? "Vaccinations booked" : "Vaccination status to confirm";
  const neutering =
    cat.sterilized === "Yes" ? (cat.gender === "Female" ? "Spayed" : cat.gender === "Male" ? "Neutered" : "Neutered or spayed") : cat.sterilized === "Planned" ? "Neutering booked" : "Neutering status to confirm";
  const microchip = isChip(cat.microchipNumber) ? "Microchipped" : "Microchip status to confirm";
  const virus = (name, value) =>
    value === "Negative"
      ? `${name} negative`
      : value === "Positive"
        ? `${name} positive`
        : value === CATS_STATUS_OPTIONS.FELV_STATUS.NOT_TESTED_VET_ADVICE
          ? `${name} not tested, on veterinary advice`
          : `${name} status to confirm`;

  return [ageText(cat, now), sex, vaccination, neutering, microchip, virus("FIV", cat.fivStatus), virus("FeLV", cat.felvStatus)].join(" | ");
}

const STOP = new Set(["the", "and", "for", "with", "cat", "cats", "home", "rescue", "foster", "mrs", "mr", "ms", "dr"]);

// Words (3 letters or more) from the names of the people and places around a cat that never
// belong in a public advert: the rescuer, the foster, whoever filled the form in, and where the cat is.
export function privateTokens(cat) {
  const members = cat.cats ?? [cat];
  const names = members.flatMap((member) => [member.rescuer, member.linkedFoster, member.foster, member.fosterContact, member.filledInBy]).filter((value) => text(value) && text(value) !== "N/A");
  const places = members.map((member) => member.fosterLocation).filter((value) => text(value) && text(value) !== "N/A");
  const split = (values) => [...new Set(values.flatMap((value) => String(value).split(/[^\p{L}]+/u)).map((word) => word.toLowerCase()).filter((word) => word.length >= 3 && !STOP.has(word)))];

  return { names: split(names), places: split(places) };
}

// The text with the names of the people around the cat taken out ("Amira" becomes "[a person]"), so
// a name typed into a free text field by the rescuer or the foster is never sent to Claude.
const catNameWords = (cat) => (cat.cats ?? [cat]).flatMap((member) => String(member.name ?? "").toLowerCase().split(/[^\p{L}]+/u)).filter(Boolean);

// A word as part of a regular expression: its special characters escaped.
const escapeWord = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function redactNames(value, cat) {
  const { names } = privateTokens(cat);
  const own = new Set(catNameWords(cat));
  let out = String(value ?? "");

  for (const word of names.filter((entry) => !own.has(entry))) {
    out = out.replace(new RegExp(`(^|[^\\p{L}])${escapeWord(word)}(?![\\p{L}])`, "giu"), "$1[a person]");
  }

  return out;
}

function mentions(content, words) {
  const lower = content.toLowerCase();

  return words.filter((word) => new RegExp(`(^|[^\\p{L}])${escapeWord(word)}([^\\p{L}]|$)`, "u").test(lower));
}

// The problems of an advert's text that can be found by rule: [{ rule, severity: "block" | "warn", message }].
// "block" stops Mia approving it; "warn" is shown and left to her. `advert` is { tagline, frontWindow, body }.
export function mechanicalChecks(advert, cat) {
  const issues = [];
  const fields = [
    ["the tagline", advert.tagline],
    ["the front window copy", advert.frontWindow],
    ["the profile", advert.body],
  ].filter(([, value]) => text(value));
  const all = fields.map(([, value]) => value).join("\n");
  const add = (rule, severity, message) => issues.push({ rule, severity, message });
  const where = (pattern) => fields.filter(([, value]) => pattern.test(value)).map(([label]) => label).join(" and ");

  if (/[–—]/.test(all)) add("dashes", "block", `An em dash or en dash is used in ${where(/[–—]/)}. IBKT never uses them.`);
  if (/\p{Extended_Pictographic}/u.test(all)) add("emoji", "block", `An emoji is used in ${where(/\p{Extended_Pictographic}/u)}.`);

  const banned = all.match(/fur[\s-]?baby|fur[\s-]?babies|hooman|purr+fect|fur[\s-]?ever|furr[\s-]?ever/i);

  if (banned) add("banned", "block", `The phrase "${banned[0]}" is not IBKT's voice.`);

  if (/[£$€]\s?\d|\b\d[\d,.]*\s?(pounds|gbp|usd|euros?)\b/i.test(all)) add("money", "block", "A money figure is used. Adverts never name an amount.");
  if (/[\w.+-]+@[\w-]+\.[\w.]+|https?:\/\/|www\.|(\+|\b0)\d[\d\s-]{8,}\d/i.test(all)) add("contact", "block", "A contact detail (email, phone number or web address) is used.");
  if (/\b\d{9,15}\b/.test(all)) add("microchip", "block", "A long number that looks like a microchip number is used.");
  if (/\[[^\]]{2,40}\]/.test(all)) add("placeholder", "block", "A [placeholder] from the template is still in the text.");

  const words = wordCount(advert.frontWindow);

  if (text(advert.frontWindow) && (words < FRONT_WINDOW_MIN_WORDS || words > FRONT_WINDOW_MAX_WORDS)) {
    add("frontWindowLength", "block", `The front window copy has ${words} words. It must have ${FRONT_WINDOW_MIN_WORDS} to ${FRONT_WINDOW_MAX_WORDS}.`);
  }

  const profileWords = wordCount(advert.body);

  if (text(advert.body) && (profileWords < PROFILE_WARN_MIN_WORDS || profileWords > PROFILE_WARN_MAX_WORDS)) {
    add("profileLength", "warn", `The profile has ${profileWords} words. The template asks for about 200 to 350.`);
  }

  const { names, places } = privateTokens(cat);
  const catWords = new Set(catNameWords(cat));
  const nameHits = mentions(all, names.filter((word) => !catWords.has(word)));
  const placeHits = mentions(all, places.filter((word) => !catWords.has(word)));

  if (nameHits.length) add("privateNames", "block", `The name "${nameHits[0]}" belongs to a person around the cat (rescuer, foster or whoever filled in the form). Adverts never name people.`);
  if (placeHits.length) add("privatePlace", "warn", `"${placeHits[0]}" is where the cat is now. Adverts never say where a cat is, unless it is part of the rescue story.`);
  if (/\w+, [\w' -]+, (and|or) /i.test(all)) add("oxfordComma", "warn", "There may be an Oxford comma (a comma before \"and\" or \"or\" at the end of a list).");

  return issues;
}

export const hasBlocking = (issues) => issues.some((issue) => issue.severity === "block");
