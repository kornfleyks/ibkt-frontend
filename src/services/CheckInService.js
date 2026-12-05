import { serverGet, serverPost } from "./MondayService";

// Form C, the check-ins about listed cats (server/checkIns/routes.js). The calls of
// the person answering are public (the code in the address is the only credential), so
// they use fetch directly and never touch the session, like CatFormService.js.
const SERVER_URL = import.meta.env.VITE_SERVER_URL;

async function publicRequest(path, init) {
  const response = await fetch(`${SERVER_URL}${path}`, init);
  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(result.error || "Request failed.");

    error.status = response.status;
    throw error;
  }

  return result;
}

// { catName, answered, expiresAt, filesAdded }. Throws (status 404) when the link has expired.
export function getCheckIn(code) {
  return publicRequest(`/api/public/cat-checkin/${encodeURIComponent(code)}`);
}

// Sends the answers: { stillWith, otherText?, howDoing?, health?, behaviour?, anythingElse? }.
export function submitCheckIn(code, answers) {
  return publicRequest(`/api/public/cat-checkin/${encodeURIComponent(code)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ answers }),
  });
}

// kind: photos | videos | medicalDocuments
export function uploadCheckInFile(code, kind, file) {
  const formData = new FormData();

  formData.append("kind", kind);
  formData.append("file", file);

  return publicRequest(`/api/public/cat-checkin/${encodeURIComponent(code)}/files`, { method: "POST", body: formData });
}

// "Send an update": makes a check-in the Rescue Partner fills in now. Resolves to { code }.
export function createUpdateLink(catId) {
  return serverPost(`/api/rescuer-portal/cats/${catId}/update-link`, {});
}

// ---- Staff ----

// The answers waiting for Mia and the ones decided in the last 30 days:
// [{ id, catId, catName, catCode, catStatus, status, urgent, answers, answeredAt, recipientName, source, pendingFiles, decidedBy, decidedAt }].
export async function getUpdatesToReview() {
  return (await serverGet("/api/check-ins/review")).items;
}

// Super Admin only. Resolves to { ok, notes: [what was done] }.
export function acceptUpdate(id) {
  return serverPost(`/api/check-ins/${id}/accept`, {});
}

export function dismissUpdate(id, note) {
  return serverPost(`/api/check-ins/${id}/dismiss`, note ? { note } : {});
}
