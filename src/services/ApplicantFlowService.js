import { serverGet, serverPost } from "./MondayService";

// The emails to an applicant and their referees (staff, server/applicantFlow/staffRoutes.js) and the pages
// an applicant or a referee opens from an emailed link (server/applicantFlow/publicRoutes.js, no sign-in).
const SERVER_URL = import.meta.env.VITE_SERVER_URL;

// What can be sent for an application, its referees and the state of the links it has sent (never their codes).
export function getApplicantEmails(applicationId) {
  return serverGet(`/api/applications/${applicationId}/applicant-emails`);
}

// What an email will say, before it is sent: { subject, paragraphs, buttons, after, signOff }. Nothing is sent.
export function previewApplicantEmail(applicationId, template, message = "") {
  return serverPost(`/api/applications/${applicationId}/applicant-emails/preview`, { template, message });
}

// template: a key of the server's STAFF_TEMPLATES. `message` is the text of "more" and "update", or a personal note.
export function sendApplicantEmail(applicationId, template, message = "") {
  return serverPost(`/api/applications/${applicationId}/applicant-emails`, { template, message });
}

export function sendRefereeRequest(applicationId, slot) {
  return serverPost(`/api/applications/${applicationId}/referee-requests`, { slot });
}

export function getForm2Answers(applicationId) {
  return serverGet(`/api/applications/${applicationId}/form2-answers`);
}

async function readResult(response) {
  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(result.error || "Request failed.");

    error.fields = result.fields;
    error.status = response.status;
    throw error;
  }

  return result;
}

const open = (kind, code) => `${SERVER_URL}/api/public/${kind}/${encodeURIComponent(code)}`;

export async function getLinkContext(kind, code) {
  return readResult(await fetch(open(kind, code)));
}

// kind: form2 | reference. answers: { questionKey: value }, files already uploaded (their tokens).
export async function submitLinkForm(kind, code, answers, website = "") {
  return readResult(await fetch(open(kind, code), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers, website }) }));
}

// The video, sent with its progress so a long upload does not look stuck. Resolves when the server has it.
export function uploadHomeVideo(code, file, onProgress) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const body = new FormData();

    body.append("file", file);
    request.open("POST", open("home-video", code));
    request.upload.onprogress = (event) => event.lengthComputable && onProgress?.(event.loaded / event.total);
    request.onload = () => {
      let result;

      try {
        result = JSON.parse(request.responseText);
      } catch {
        result = {};
      }

      if (request.status >= 200 && request.status < 300) resolve(result);
      else reject(Object.assign(new Error(result.error || "The video could not be sent."), { status: request.status }));
    };
    request.onerror = () => reject(new Error("The connection dropped. Please try again."));
    request.send(body);
  });
}

// Send on the home video page: the applicant has sent every video, and the link closes.
export async function finishHomeVideos(code) {
  return readResult(await fetch(`${open("home-video", code)}/done`, { method: "POST" }));
}

// Ask Queenie's shortlist of cats for an application: { shortlist: [{ catId, catName, reason, watchOut }], note, mock }.
export function askMatchShortlist(applicationId) {
  return serverPost(`/api/applications/${applicationId}/match-shortlist`, {});
}

// The adopter, the matched cat and the call notes side by side, with the Call 2 pack.
export function getMatchView(applicationId) {
  return serverGet(`/api/applications/${applicationId}/match-view`);
}
