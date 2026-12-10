import { serverGet, serverPost } from "./MondayService";

// The debrief of an application (server/debrief/routes.js). Every Admin and Volunteer can read it.

// { applicationId, name, overview: [{ label, value }], versions (newest first), assessment | null, canEdit }.
// A version is { version, runId, output, createdAt, createdBy, acceptedBy, acceptedAt }.
export function getDebrief(applicationId) {
  return serverGet(`/api/applications/${applicationId}/debrief`);
}

// Saves section 5 ({ observations, concerns, catSuitability, decision, rationale }). The reviewer and the date are set by the
// server. Admins and the application's Case Owner only. Answers the assessment as saved.
export async function saveDebriefAssessment(applicationId, values) {
  return (await serverPost(`/api/applications/${applicationId}/debrief/assessment`, values)).assessment;
}

// [{ applicationId, name, updatedAt }]: the applications that have a debrief, newest first.
export function listDebriefs() {
  return serverGet("/api/debriefs");
}
