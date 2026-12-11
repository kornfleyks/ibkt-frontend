import { ACTIVE_APPLICATIONS_STATUS_OPTIONS } from "./statuses/activeApplicationsStatuses.js";

// Where an application is in IBKT's adoption journey, worked out from what is already on the
// record (client brief, 30 Nov 2026, section 3). Nothing is stored: the stage is derived, so it
// can never disagree with the fields staff already fill in. Shared by the server (the Approve
// check) and the screens (the pipeline board and the Ready for Mia list).

const { ADOPTION_STAGE } = ACTIVE_APPLICATIONS_STATUS_OPTIONS;

const YES = "Yes";

// The columns of the pipeline board, in journey order.
export const PIPELINE_STAGES = [
  { key: "new", label: "New" },
  { key: "call1", label: "Call 1" },
  { key: "video", label: "Home video" },
  { key: "matching", label: "Matching" },
  { key: "call2", label: "Call 2" },
  { key: "references", label: "References" },
  { key: "ready", label: "Ready for Mia" },
  { key: "approved", label: "Approved" },
];

// True when Call 2 is required and has not happened yet: it has neither a date nor a summary.
export const call2Outstanding = (application) => application.call2Required === YES && !String(application.call2Date ?? "").trim() && !String(application.call2Summary ?? "").trim();

// Why an application can't be approved yet: a list of sentences, empty when it can. Mia's rule: a cat is matched, the
// home video is approved, Call 2 took place if it is required (client test of 9 Dec 2026), and the references are back
// (References Submitted is Yes).
export function approvalProblems(application) {
  const problems = [];

  if ((application.linkedCatIds ?? []).length === 0) problems.push("Match a cat to this application on the Matching page.");
  if (application.videoApproved !== YES) problems.push("Approve the home video on the Screening tab.");
  if (call2Outstanding(application)) problems.push("Call 2 is required: add its date or summary on the Screening tab once it has taken place.");
  if (application.referencesSubmitted !== YES) problems.push("Set References Submitted to Yes on the References tab once the references are back.");

  return problems;
}

// True for an application that is waiting for Mia's final approval.
export function isReadyForMia(application) {
  return application.adoptionStage === ADOPTION_STAGE.ACTIVE_APPLICATION && approvalProblems(application).length === 0;
}

// The pipeline column of an application, or null when it is not in the pipeline (rejected or
// archived). An active application that can be approved is Ready for Mia whatever else is open;
// otherwise it sits at the first step not done yet.
export function pipelineStageOf(application) {
  switch (application.adoptionStage) {
    case ADOPTION_STAGE.NEW_APPLICATION:
      return "new";
    case ADOPTION_STAGE.APPROVED_APPLICATION:
    case ADOPTION_STAGE.COMPLETED_APPLICATION:
      return "approved";
    case ADOPTION_STAGE.ACTIVE_APPLICATION:
      break;
    default:
      return null;
  }

  if (isReadyForMia(application)) return "ready";
  if (application.call1Completed !== YES) return "call1";
  if (application.videoApproved !== YES) return "video";
  if ((application.linkedCatIds ?? []).length === 0) return "matching";
  if (call2Outstanding(application)) return "call2";

  return "references";
}
