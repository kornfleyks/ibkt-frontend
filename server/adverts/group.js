import { readinessProblems } from "../../src/constants/catReadiness.js";
import { getCat } from "../cats.js";
import { factsLine } from "./rules.js";

// A bonded group of 2 or 3 cats has one advert and one website listing (client brief, 2 Dec 2026, item 2.7). The advert is
// kept under the cat with the lowest id (the lead), so every cat of the group reads and writes the same rows. The code of
// the adverts works on a "subject": a single cat as it is, or for a group the lead cat with `name` set to all the names
// ("Luca and Leo") and `cats` holding every cat of the group. `id` is always the id the advert is kept under.

const namesText = (names) => (names.length > 2 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names.join(" and "));

// The subject of the advert of a cat: the cat itself when it has no bonded cat.
export async function advertSubject(cat) {
  const ids = [...new Set([String(cat.id), ...(cat.bondedWithIds ?? []).map(String)])];

  if (ids.length < 2) return cat;

  const cats = (await Promise.all(ids.map((id) => (id === String(cat.id) ? cat : getCat(id))))).filter(Boolean).sort((a, b) => Number(a.id) - Number(b.id));

  if (cats.length < 2) return cat;

  return { ...cats[0], name: namesText(cats.map((item) => item.name)), cats };
}

// The cats of a subject, one for a single cat.
export const membersOf = (subject) => subject.cats ?? [subject];

// What still stops the advert from being written: the listing check of every cat of the group. For a group each item names its cat.
export function readinessOf(subject) {
  if (!subject.cats) return readinessProblems(subject);

  return subject.cats.flatMap((cat) => readinessProblems(cat).map((problem) => ({ ...problem, label: `${cat.name}: ${problem.label}` })));
}

// The facts line under the headline: one line for a cat, one line for each cat of a group.
export function factsOf(subject) {
  return subject.cats ? subject.cats.map((cat) => `${cat.name}: ${factsLine(cat)}`).join("\n") : factsLine(subject);
}
