import { serverGet, serverPost } from "./MondayService";

// The Rescuer Agreement (server/rescuerAgreement/routes.js). The calls for the
// person signing are public, so they use fetch directly (like
// CatShareLinkService.js) and never touch the session. The Admin calls are
// for the Rescuers page.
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

// The address of the agreement PDF.
export function agreementFileUrl(file) {
  return `${import.meta.env.BASE_URL}${file}`;
}

// { firstName, version, date, file, points: [{ id, text }], expiresAt }. Throws
// (status 404) when the link has expired or was already used.
export function getAgreement(code) {
  return publicRequest(`/api/public/rescuer-agreements/${encodeURIComponent(code)}`);
}

// Signs: { typedName, points: [ids ticked] }. Resolves to { ok, signupCode },
// the code that opens the sign-up page.
export function signAgreement(code, { typedName, points }) {
  return publicRequest(`/api/public/rescuer-agreements/${encodeURIComponent(code)}/sign`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ typedName, points }),
  });
}

// { firstName, lastName, email, phone } of a form link (phone is the text from
// the Wix form, or null). Throws (status 404) when the link has expired or was
// already used.
export function getSignup(code) {
  return publicRequest(`/api/public/rescuer-agreements/signup/${encodeURIComponent(code)}`);
}

// "Save draft" on the form: keeps the answers for the same link. Throws (status
// 404) when the link has expired or was already used.
export function saveSignupDraft(code, answers) {
  return publicRequest(`/api/public/rescuer-agreements/signup/${encodeURIComponent(code)}/draft`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ answers }),
  });
}

// ---- Admin (the Rescuers page) ----

function withDates(request) {
  const { agreement } = request;

  return {
    ...request,
    receivedAt: request.receivedAt ? new Date(request.receivedAt) : null,
    packEmailSentAt: request.packEmailSentAt ? new Date(request.packEmailSentAt) : null,
    agreement: {
      ...agreement,
      expiresAt: agreement.expiresAt ? new Date(agreement.expiresAt) : null,
      signedAt: agreement.signedAt ? new Date(agreement.signedAt) : null,
      emailAt: agreement.emailAt ? new Date(agreement.emailAt) : null,
    },
  };
}

// The rescuer requests that came from Wix, newest first. Each has `agreement`:
// { status: "none" | "sent" | "expired" | "signed" | "signedUp", ... }, and
// `stage`: "applied" | "sent" | "expired" | "signed" | "approved" | "active" | "declined".
export async function getWixRequests() {
  return (await serverGet("/api/wix-rescuer-submissions")).submissions.map(withDates);
}

// Approves a request: makes the agreement link and emails it. Resolves to
// { ok, expiresAt, email: { status, error? } }.
export function approveWixRequest(id) {
  return serverPost(`/api/wix-rescuer-submissions/${id}/agreement`, {});
}

// A new link to the Rescue Partner form, emailed, for a person who signed and has not filled it in.
export function resendSignupLink(id) {
  return serverPost(`/api/wix-rescuer-submissions/${id}/signup-link`, {});
}

// The decline email as it would be sent: { to, subject, html }. Nothing is sent. Super Admin only.
export function getDeclinePreview(id) {
  return serverGet(`/api/wix-rescuer-submissions/${id}/decline-preview`);
}

// Declines a request that has no agreement yet and emails the person. Super Admin only.
// Resolves to { ok, email: { status, error? } }.
export function declineWixRequest(id) {
  return serverPost(`/api/wix-rescuer-submissions/${id}/decline`, {});
}

// Sends the agreement to an existing partner who has no Wix request:
// { firstName, lastName, email }. Super Admin only. Resolves like approveWixRequest.
export function inviteExistingRescuer(person) {
  return serverPost("/api/admin/rescuer-invitations", person);
}
