import { serverGet, serverPost, serverUpload, serverDelete } from "./MondayService";

// The rescuer portal's server calls (server/rescuerPortal/routes.js). The
// server works out who the rescuer is from their login.

// { breed: [...], colour: [...], maxBondedCats } - the last is the most cats
// that can be added together.
export function getPortalOptions() {
  return serverGet("/api/rescuer-portal/options");
}

// The rescuer's own cats, newest first:
// [{ id, name, status, addedAt, photoCount, videoCount, documentCount, canAddFiles, advertLive }]
// The tasks the partner owes, most urgent first (the same list as the daily email):
// [{ key, catName, title, line, dueDate, state: "overdue" | "soon" | "todo", path }]
export function getMyTasks() {
  return serverGet("/api/rescuer-portal/tasks");
}

export async function getMyCats() {
  const cats = await serverGet("/api/rescuer-portal/cats");

  return cats.map((cat) => ({ ...cat, addedAt: cat.addedAt ? new Date(cat.addedAt) : null }));
}

// Creates the cat (Intake, linked to this rescuer) and resolves to { id, name }.
export function addPortalCat(input) {
  return serverPost("/api/rescuer-portal/cats", input);
}

// Creates two or more cats together, linked as a bonded group: `cats` is a
// list of the same input as addPortalCat. Resolves to { cats: [{ id, name }] }
// in the order sent.
export function addPortalCatGroup(cats) {
  return serverPost("/api/rescuer-portal/cat-group", { cats });
}

// kind: photos | videos | medicalDocuments | passportFile
export function uploadPortalFile(catId, kind, file) {
  const formData = new FormData();

  formData.append("kind", kind);
  formData.append("file", file);

  return serverUpload(`/api/rescuer-portal/cats/${catId}/files`, formData);
}

// ---- Form B, the cat form (server/rescuerPortal/routes.js) ----

// The cat's form: { id, name, catCode, status, editable, values, files: { photos: [{ name }], videos, medicalDocuments, passportFile },
// missing: [what is still needed to list the cat], confirmedBy, submittedAt }.
export function getPortalCat(id) {
  return serverGet(`/api/rescuer-portal/cats/${id}`);
}

// "Save draft": writes the answers onto the cat. Resolves to { ok, saved }.
export function savePortalCat(id, values) {
  return serverPost(`/api/rescuer-portal/cats/${id}`, values);
}

// "Submit": { confirmedBy } the typed name of the person confirming that the answers are accurate.
export function submitPortalCat(id, confirmedBy) {
  return serverPost(`/api/rescuer-portal/cats/${id}/submit`, { confirmedBy, confirm: true });
}

// Removes one file from the cat (while it is Intake). kind: photos | videos | medicalDocuments | passportFile.
export function removePortalFile(catId, kind, assetId) {
  return serverDelete(`/api/rescuer-portal/cats/${catId}/files/${kind}/${assetId}`);
}

// Short-lived links to look at the files of one of the partner's own cats (server/catFiles.js).
export function getPortalFileLinks(catId) {
  return serverGet(`/api/rescuer-portal/cats/${catId}/file-links`);
}

// The live advert of one of the partner's own cats, read only: { live: null | { tagline, frontWindow, body,
// factsLine, availability, approvedAt } }. The internal notes are not sent.
export function getPortalAdvert(catId) {
  return serverGet(`/api/rescuer-portal/cats/${catId}/advert`);
}
