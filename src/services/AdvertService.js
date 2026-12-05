import { serverGet, serverPost } from "./MondayService";

// The advert of a cat (server/adverts/routes.js): the live (approved) version, the working copy, the
// checks and why Approve is not possible yet. Every call answers the whole state:
// { enabled, missing, availability, factsLine, needsReview, live, working, canChange, canApprove,
//   blockers, versions }. `live` and `working` are versions { id, status, tagline, frontWindow, body,
// internalNotes, instruction, createdBy, createdAt, ... }; `working` also has `checks`.
const path = (catId, tail = "") => `/api/cats/${encodeURIComponent(catId)}/advert${tail}`;

export function getAdvert(catId) {
  return serverGet(path(catId));
}

// Writes the advert again when none was written (the first attempt failed).
export function writeAdvertAgain(catId) {
  return serverPost(path(catId, "/write"), {});
}

// "Ask Queenie to change…": the change as Mia typed it. Takes several seconds.
export function askQueenieToChange(catId, instruction) {
  return serverPost(path(catId, "/change"), { instruction });
}

// Saves a manual edit as a new version: { tagline, frontWindow, body, internalNotes }.
export function saveAdvertEdit(catId, advert) {
  return serverPost(path(catId, "/edit"), advert);
}

// Runs the checks on the working copy again.
export function checkAdvertAgain(catId) {
  return serverPost(path(catId, "/check"), {});
}

// Makes an earlier version the working copy.
export function restoreAdvertVersion(catId, versionId) {
  return serverPost(path(catId, "/restore"), { versionId });
}

// Mia approves exactly the draft she was looking at. `readChecks` is her confirmation that she read what the checks found.
export function approveAdvert(catId, draftId, readChecks) {
  return serverPost(path(catId, "/approve"), { draftId, readChecks });
}
