import { ACTIVE_APPLICATIONS } from "../../src/constants/boards/activeApplications.js";
import { CATS_STATUS_OPTIONS } from "../../src/constants/statuses/catsStatuses.js";
import { HttpError } from "../httpAnswer.js";
import { InputError } from "../database/boardRecords.js";
import { isDatabaseEnabled } from "../database/db.js";
import { listCats } from "../cats.js";
import { buildBondedGroups } from "../../src/utils/bondedGroups.js";
import { redactNames } from "../adverts/rules.js";
import { logActivity, getItemName } from "../activityLog.js";
import { recordAiUsage } from "../aiUsage/store.js";
import { aiProvider, aiProviderName } from "./provider.js";
import { readApplication } from "./applicationFields.js";
import * as runs from "./runsStore.js";

// Ask Queenie's shortlist (client brief, 30 Nov 2026: "Ask Queenie's shortlist with reasons. A person always
// chooses"): up to 3 cats that are ready for a home and suit an application, each with a reason and the honest
// point to check. It only suggests: the team still picks a cat in the match dialog. The run is kept in ai_runs
// (kind match_shortlist) so the usage and the history are on record. docs/application-flow.md.

const BOARD_ID = ACTIVE_APPLICATIONS.BOARD_ID;
const CAT_STATUS = CATS_STATUS_OPTIONS.STATUS;
const MAX_CATS = 30;
const MAX_SUGGESTED = 3;
const TEXT_LIMIT = 400;
const HOUR_MS = 60 * 60 * 1000;
const MAX_PER_USER_PER_HOUR = 20;
const asked = new Map();

// What is said about a cat to the AI: what was answered, with the names of the people around it taken out.
const DETAIL_FIELDS = [
  ["age", "Age (years)"],
  ["gender", "Sex"],
  ["energyLevel", "Energy"],
  ["lapCat", "Lap cat"],
  ["childFriendly", "Good with children"],
  ["catFriendly", "Good with other cats"],
  ["dogFriendly", "Good with dogs"],
  ["indoorOnly", "Indoor only"],
  ["personalitySummary", "Personality"],
  ["idealHome", "Ideal home"],
  ["honestNote", "Something an adopter should know"],
  ["fears", "Fears"],
  ["medicalSummary", "Medical"],
  ["bondedWith", "Bonded with"],
];
const EMPTY = new Set(["", "n/a", "unknown", "none", "-"]);

// What the debrief also reads about a cat: the cat's own diet and notes, so that the applicant's stated arrangements can be
// set beside them (for example a prescription food). Food is guidance for adopters, but a cat's own diet is a documented need.
const DEBRIEF_FIELDS = [...DETAIL_FIELDS, ["specialDiet", "Special diet"], ["specialNotes", "Special notes"]];

export const catDetailsForMatching = (cat) => detailsOf(cat, DETAIL_FIELDS);
export const catDetailsForDebrief = (cat) => detailsOf(cat, DEBRIEF_FIELDS);

function detailsOf(cat, fields) {
  return fields.map(([key, label]) => {
    const raw = cat[key] === null || cat[key] === undefined ? "" : String(cat[key]).trim();

    return EMPTY.has(raw.toLowerCase()) ? null : `${label}: ${redactNames(raw.slice(0, TEXT_LIMIT), cat)}`;
  })
    .filter(Boolean)
    .join("\n");
}

function allowed(userId) {
  const now = Date.now();
  const recent = (asked.get(userId) ?? []).filter((time) => now - time < HOUR_MS);

  if (recent.length >= MAX_PER_USER_PER_HOUR) {
    asked.set(userId, recent);
    return false;
  }

  recent.push(now);
  asked.set(userId, recent);

  return true;
}

const isFree = (cat) => cat.status === CAT_STATUS.ADOPTION_READY && !cat.linkedAdopterId;

// A candidate is a single cat, or a whole bonded group, because bonded cats are adopted together. A group is a
// candidate only when every cat of it is ready for a home and not promised to someone, as in the match dialog.
// `id` is the first cat of the group (the answer's catId), `catIds` all of its cats.
export function candidatesFrom(cats) {
  return buildBondedGroups(cats)
    .filter((group) => group.cats.every(isFree))
    .slice(0, MAX_CATS)
    .map((group) => {
      const [first] = group.cats;

      if (group.cats.length === 1) return { id: String(first.id), catIds: [String(first.id)], name: first.name, details: catDetailsForMatching(first) };

      const members = group.cats.map((cat) => `Cat ${cat.name}:\n${catDetailsForMatching(cat)}`).join("\n\n");

      return {
        id: String(first.id),
        catIds: group.cats.map((cat) => String(cat.id)),
        name: group.cats.map((cat) => cat.name).join(" & "),
        details: `A bonded group of ${group.cats.length} cats. They must be adopted together, never one without the others.\n\n${members}`,
      };
    });
}

// The AI's answer, checked: only candidate ids, text of bounded length, at most three, no repeats.
export function checkShortlist(output, candidates) {
  if (!output || !Array.isArray(output.shortlist)) throw new Error("The AI answered in the wrong shape.");

  const byId = new Map(candidates.map((cat) => [String(cat.id), cat]));
  const seen = new Set();
  const shortlist = [];

  for (const entry of output.shortlist) {
    const catId = String(entry?.catId ?? "");

    if (!byId.has(catId) || seen.has(catId)) continue;
    if (typeof entry.reason !== "string" || !entry.reason.trim()) continue;

    seen.add(catId);
    shortlist.push({
      catId,
      catIds: byId.get(catId).catIds ?? [catId],
      catName: byId.get(catId).name,
      reason: entry.reason.trim().slice(0, 800),
      watchOut: typeof entry.watchOut === "string" ? entry.watchOut.trim().slice(0, 500) : "",
    });
  }

  return { shortlist: shortlist.slice(0, MAX_SUGGESTED), note: typeof output.note === "string" ? output.note.trim().slice(0, 300) : "" };
}

export async function matchShortlist({ applicationId, actor, userId }) {
  if (!isDatabaseEnabled()) throw new HttpError(503, "The shortlist needs the app's database, which isn't set up on this server.");

  const provider = aiProvider();

  if (!provider?.shortlist || (provider.ready && !provider.ready())) throw new HttpError(503, `The AI provider "${aiProviderName()}" isn't set up on this server.`);

  const application = await readApplication(applicationId);

  if (!application) throw new HttpError(404, "Application not found.");
  if (!allowed(String(userId))) throw new InputError("You have asked for a lot of shortlists in the last hour. Please try again later.");

  const candidates = candidatesFrom(await listCats());

  if (candidates.length === 0) return { shortlist: [], note: "No cat is ready for a home and free right now.", mock: aiProviderName() === "mock" };

  let result;

  try {
    result = await provider.shortlist({ application, cats: candidates });
  } catch (err) {
    console.error("Match shortlist: the provider failed.", err);
    if (provider.name !== "mock" && !err.public) await recordAiUsage({ provider: provider.name, model: provider.model, ok: false, error: err.message });
    if (err.public) throw new HttpError(err.status, err.message);
    throw new HttpError(502, "The AI couldn't make a shortlist. Try again in a moment.");
  }

  if (provider.name !== "mock") await recordAiUsage({ provider: provider.name, model: result.model, usage: result.usage });

  let checked;

  try {
    checked = checkShortlist(result.output, candidates);
  } catch (err) {
    console.error("Match shortlist: unusable answer.", err.message);
    throw new HttpError(502, `The AI's answer couldn't be used (${err.message}). Try again.`);
  }

  await runs
    .createAccepted({
      boardId: BOARD_ID,
      applicationId,
      kind: "match_shortlist",
      provider: provider.name,
      model: result.model,
      input: { candidates: candidates.flatMap((cat) => cat.catIds) },
      output: checked,
      by: { id: String(userId), name: actor.name, role: "" },
    })
    .catch((err) => console.error("Match shortlist: couldn't keep the run.", err.message));

  const itemName = (await getItemName(applicationId)) || `item ${applicationId}`;

  logActivity({
    actorId: actor.id,
    actorName: actor.name,
    boardId: BOARD_ID,
    boardName: "Active Applications",
    itemId: applicationId,
    itemName,
    actionType: "Updated",
    description: `${actor.name} asked Ask Queenie for a shortlist of cats for ${itemName}`,
    fieldChanged: "AI Review",
  });

  return { ...checked, mock: provider.name === "mock" };
}
