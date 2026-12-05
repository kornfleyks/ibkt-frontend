import { serverPost } from "./MondayService";

// The cat form for a foster (server/catForm/routes.js). The calls of the foster are
// public (the code in the address is the only credential), so they use fetch
// directly and never touch the session, like RescuerAgreementService.js.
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

// The form of the foster's link: { catName, partnerFirstName, foster: { firstName, lastName, email, phone },
// values, files: { photos: [{ name }], ... }, missing: [...], savedAt, expiresAt }. Throws (status 404)
// when the link has stopped working and (status 410) when IBKT has taken the cat over.
export function getFosterForm(code) {
  return publicRequest(`/api/public/cat-form/${encodeURIComponent(code)}`);
}

// Saves what the foster entered: foster is { firstName, lastName, email, phone: { country, number } } and
// answers the form's values. Resolves to { ok, saved, missing }.
export function saveFosterForm(code, foster, answers) {
  return publicRequest(`/api/public/cat-form/${encodeURIComponent(code)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ foster, answers }),
  });
}

// kind: photos | videos | medicalDocuments | passportFile
export function uploadFosterFile(code, kind, file) {
  const formData = new FormData();

  formData.append("kind", kind);
  formData.append("file", file);

  return publicRequest(`/api/public/cat-form/${encodeURIComponent(code)}/files`, { method: "POST", body: formData });
}

// ---- The Rescue Partner's side ----

// Emails the foster of one of the partner's cats the link to its form, and the
// partner a copy: { firstName, lastName, email }. Resolves to { ok, email: { status, error? } }.
export function inviteFosterToCatForm(catId, foster) {
  return serverPost(`/api/rescuer-portal/cats/${catId}/foster-invitation`, foster);
}
