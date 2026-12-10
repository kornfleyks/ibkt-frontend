import { ACTIVE_APPLICATIONS_STATUS_OPTIONS as S } from "./statuses/activeApplicationsStatuses.js";

// The AI reviews of an application (server/aiReview/). Each run proposes
// values for `fields`; a person accepts the whole draft or discards it.
// Shared by the server (what a provider must answer, checked) and the app
// (labels in the draft dialog and history).

// Application field -> how the AI's value is shaped.
//   type: "text" (free text, `optional` lets it be empty) | "status" (one of `options`) | "score" (whole number min-max) |
//         "table" (a list of rows, each with a text for every one of `columns`; an empty list is allowed)
//
// Client answers of 10 Dec 2026: no AI output gives a score, a risk level, a recommendation, a suggested next action,
// "Call 2 required" or an outcome. The score, recommendation, sentiment, concerns, review and next action fields below are
// kept only so that the history of older runs can still be shown. No review kind writes them any more.
export const AI_REVIEW_FIELDS = {
  aiSummary: { label: "AI Summary", type: "text" },
  aiReview: { label: "AI Review (older runs)", type: "text" },
  aiConcerns: { label: "AI Concerns (older runs)", type: "text" },
  aiMissingInformation: { label: "Missing Information", type: "text" },
  suggestedQuestions: { label: "Suggested Questions", type: "text" },
  suggestedNextAction: { label: "Suggested Next Action (older runs)", type: "text" },
  aiRecommendation: { label: "AI Recommendation (older runs)", type: "status", options: Object.values(S.AI_RECOMMENDATION) },
  aiRiskScore: { label: "AI Risk Score (older runs)", type: "score", min: 0, max: 100, hint: "0-100, higher = riskier" },
  call1Summary: { label: "Call 1 Summary", type: "text" },
  call1Sentiment: { label: "Call 1 Sentiment (older runs)", type: "status", options: Object.values(S.CALL_1_SENTIMENT) },
  call2Required: { label: "Call 2 Required (older runs)", type: "status", options: Object.values(S.CALL_2_REQUIRED) },
  call2Summary: { label: "Call 2 Summary", type: "text" },
  callSummary: { label: "Call Summary", type: "text" },
  // The references review: saved to the References tab's notes. The outcome is filled by a person.
  referenceNotes: { label: "Reference Notes", type: "text" },
  referenceOutcome: { label: "Reference Outcome", type: "status", options: Object.values(S.REFERENCE_OUTCOME) },
  // The brief for Mia: kept with the run (keepOnly), not saved to a column. Facts and open points only.
  decisionBrief: { label: "Decision Brief", type: "text" },
  // The debrief (sections 1 to 4 of the template): kept with the run, never saved to a column.
  debriefCallNarrative: { label: "1. Call debrief", type: "text" },
  debriefNonAlignment: { label: "2. Non-alignment with IBKT requirements", type: "table", columns: ["reference", "statement"] },
  debriefOutstanding: { label: "3. Outstanding information and follow-up", type: "table", columns: ["topic", "detail"] },
  debriefNextSteps: { label: "4. Agreed next steps", type: "text" },
  debriefChanges: { label: "What changed in this update", type: "text", optional: true },
};

export const AI_REVIEW_KINDS = {
  // Call preparation for Call 1 (approved exception): a summary, the gaps and the questions. No concerns, no verdict.
  form_review: {
    label: "Application form review",
    fields: ["aiSummary", "aiMissingInformation", "suggestedQuestions"],
  },
};

// Reviews that are not about the form. `keepOnly` ones are not saved to the application: the run itself is the
// result (the brief for Mia), made accepted at once, and they never replace another open draft. `noSave` ones are drafts
// that a person accepts, but accepting saves nothing to the application: the accepted run is the result (the debrief).
AI_REVIEW_KINDS.references_review = {
  label: "References review",
  references: true,
  fields: ["referenceNotes"],
};

AI_REVIEW_KINDS.decision_brief = {
  label: "Brief for Mia",
  references: true,
  keepOnly: true,
  fields: ["decisionBrief"],
};

// One debrief for each applicant (docs/debrief.md): every accepted run is a version of it, and an update records what
// changed, what was clarified and what is still open. It reads every call.
AI_REVIEW_KINDS.debrief = {
  label: "Debrief",
  references: true,
  debrief: true,
  noSave: true,
  fields: ["debriefCallNarrative", "debriefNonAlignment", "debriefOutstanding", "debriefNextSteps", "debriefChanges"],
};

// The first call that is an "extra call" (docs/screening-extra-calls.md).
export const FIRST_EXTRA_CALL = 3;

// The kind for a review key, or null when it isn't one. The Call 1 and Call 2 reviews (call_1_review ...) were replaced by the
// debrief on 10 Dec 2026, so their runs are history only.
export function aiReviewKind(key) {
  return Object.hasOwn(AI_REVIEW_KINDS, key ?? "") ? AI_REVIEW_KINDS[key] : null;
}

// Labels of the kinds of older runs, for the history.
export const RETIRED_KIND_LABEL = /^call_(\d+)_review$/;

export const AI_RUN_STATUS = {
  DRAFT: "draft",
  ACCEPTED: "accepted",
  DISCARDED: "discarded",
  SUPERSEDED: "superseded",
};
