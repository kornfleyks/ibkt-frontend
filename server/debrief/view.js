import { ACTIVE_APPLICATIONS } from "../../src/constants/boards/activeApplications.js";
import { AI_RUN_STATUS } from "../../src/constants/aiReviews.js";
import { PRE_ADOPTION_FORM_ID } from "../../src/constants/forms/preAdoptionForm.js";
import { getFormAnswers } from "../preAdoption/answersStore.js";
import { listCalls } from "../screening/callsStore.js";
import { readApplication } from "../aiReview/applicationFields.js";
import * as runs from "../aiReview/runsStore.js";
import { getAssessment } from "./store.js";

// What the debrief page shows (docs/debrief.md): the applicant overview made from the record (names never go to the AI, so the
// system fills this box), the accepted versions of sections 1 to 4, and section 5.

const BOARD_ID = ACTIVE_APPLICATIONS.BOARD_ID;
const clean = (value) => (typeof value === "string" ? value.trim() : "");
const dayOf = (value) => String(value ?? "").slice(0, 10);

// The overview rows, in the order of the template: [{ label, value }]. A row with nothing to say reads "Not recorded".
export function overviewRows({ application, form1, calls }) {
  const household = [
    ["Home", [clean(form1?.accommodationType), clean(form1?.homeTenure)].filter(Boolean).join(", ")],
    ["Private garden", clean(form1?.privateGarden)],
    ["Household", clean(form1?.householdMembers)],
    ["Pets", clean(form1?.currentPets)],
  ]
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}: ${value}`)
    .join(". ");
  const dates = [
    application.call1Date && `Call 1: ${dayOf(application.call1Date)}`,
    application.call2Date && `Call 2: ${dayOf(application.call2Date)}`,
    ...calls.filter((call) => call.date).map((call) => `Call ${call.call}: ${call.date}`),
  ].filter(Boolean);

  return [
    ["Applicant(s)", clean(application.name)],
    ["Cat(s) applied for", clean(application.linkedCatName)],
    ["Location", [clean(application.city), clean(application.country)].filter(Boolean).join(", ")],
    ["Property, household, pets", household],
    ["Assessment stage", clean(application.adoptionStage)],
    ["Call dates", dates.join("; ")],
    ["Case Owner", clean(application.caseOwner)],
  ].map(([label, value]) => ({ label, value: value || "Not recorded" }));
}

// The accepted debriefs, oldest first, each with its number: [{ version, runId, output, createdAt, createdBy, acceptedBy, acceptedAt }].
export async function debriefVersions(applicationId) {
  const list = (await runs.listRuns(BOARD_ID, applicationId)).filter((run) => run.kind === "debrief" && run.status === AI_RUN_STATUS.ACCEPTED);

  return list
    .reverse()
    .map((run, index) => ({ version: index + 1, runId: run.id, output: run.output, createdAt: run.createdAt, createdBy: run.createdBy, acceptedBy: run.decidedBy, acceptedAt: run.decidedAt }));
}

// null for an unknown application.
export async function debriefView(applicationId) {
  const application = await readApplication(applicationId);

  if (!application) return null;

  const [form1, calls, versions, assessment] = await Promise.all([
    getFormAnswers(applicationId, PRE_ADOPTION_FORM_ID).then((saved) => saved?.answers ?? null).catch(() => null),
    listCalls(applicationId).catch(() => []),
    debriefVersions(applicationId),
    getAssessment(applicationId),
  ]);

  return { applicationId: String(applicationId), name: clean(application.name), overview: overviewRows({ application, form1, calls }), versions: versions.reverse(), assessment };
}
