import { setApplicationLinkedCats, setApplicationMatchConfidence } from "./ActiveApplicationsService";
import { getCats, updateCatStatus } from "./CatsService";
import { serverDelete, serverGet, serverPost } from "./MondayService";
import { CATS_STATUS_OPTIONS } from "../constants/statuses/catsStatuses";
import { buildBondedGroups } from "../utils/bondedGroups";

const { STATUS } = CATS_STATUS_OPTIONS;

export function isCatMatchable(cat) {
  return cat.status === STATUS.ADOPTION_READY && !cat.linkedAdopterId;
}

// Bonded cats are only ever matched together, so a group is offered only
// when every cat in it is matchable - one reserved/unready cat blocks the
// whole group rather than silently splitting it.
export function getMatchableGroups(cats) {
  return buildBondedGroups(cats).filter((group) => group.cats.every(isCatMatchable));
}

// Monday has no multi-item transactions, so the remaining writes run with
// allSettled and every failure is reported back instead of stopping at the
// first one - the caller can then show exactly what didn't save.
async function runSteps(steps) {
  const results = await Promise.allSettled(steps.map((step) => step.run()));

  return results
    .map((result, index) => {
      if (result.status !== "rejected") {
        return null;
      }

      // The UI only shows the step; keep Monday's reason for debugging.
      console.error(`Matching step failed (${steps[index].description}):`, result.reason);
      return steps[index].description;
    })
    .filter(Boolean);
}

// Reverses a match: clears the application's Linked Cat (Monday clears the
// cats' mirrored Linked Adopter with it) and Match Confidence, and puts
// each linked cat back to "Adoption Ready". A cat that is now linked to a
// *different* application (edited on Monday since) keeps its status.
export async function unmatchApplication(application) {
  const cats = await getCats();
  const catsById = new Map(cats.map((cat) => [String(cat.id), cat]));

  await setApplicationLinkedCats(application.id, []);

  const steps = [
    {
      description: "clear Match Confidence",
      run: () => setApplicationMatchConfidence(application.id, null),
    },
  ];

  for (const linked of application.linkedCats) {
    const cat = catsById.get(String(linked.id));
    const linkedElsewhere =
      cat?.linkedAdopterId && String(cat.linkedAdopterId) !== String(application.id);

    if (!cat || linkedElsewhere) {
      continue;
    }

    steps.push({
      description: `set ${cat.name} to "${STATUS.ADOPTION_READY}"`,
      run: () => updateCatStatus(cat.id, STATUS.ADOPTION_READY),
    });
  }

  return { failed: await runSteps(steps) };
}

// ---- Match options (client decision of 9 Dec 2026, server/matchOptions/routes.js)
//
// The team puts forward one or more options (a cat, or a whole bonded group) without reserving them. Choosing one makes it
// the match: the server links its cats, sets them to Reserved and releases the other options.

// The open options of every application: { applicationId: [option] }.
export function getAllMatchOptions() {
  return serverGet("/api/match-options");
}

export function addMatchOption(applicationId, catIds) {
  return serverPost(`/api/applications/${applicationId}/match-options`, { catIds: catIds.map(String) });
}

export function removeMatchOption(applicationId, optionId) {
  return serverDelete(`/api/applications/${applicationId}/match-options/${optionId}`);
}

// Resolves to { application, failed }: `failed` names the cats that were not set to Reserved.
export function chooseMatchOption(applicationId, optionId, matchConfidence) {
  return serverPost(`/api/applications/${applicationId}/match-options/${optionId}/choose`, { matchConfidence });
}
