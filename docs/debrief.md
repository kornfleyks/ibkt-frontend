# Debrief

One versioned debrief per applicant replaces the Call 1 and Call 2 AI reviews (client answers, 10 December 2026). It follows the IBKT template for the pre-adoption screening debrief.

## Rules for the AI

- The AI gives no score, risk level, recommendation, suggested next action, "Call 2 required", Positive/Mixed/Negative or view on approving.
- The only two other AI outputs that stay are the cat shortlist and the application form review. The form review gives a summary, missing information and questions for the call.
- The AI checks only against the Gold Standard v1.0, the adoption requirements v1.0 (cited R1 to R11), the adoption contract and the cat's own record. The texts are in `server/aiReview/documents/` and are read on every run, so a change applies to the next run.
- Missing information is never a flag. Food is guidance and is never flagged.

## Sections

1. Call debrief (`debriefCallNarrative`).
2. Non-alignment with IBKT requirements (`debriefNonAlignment`, a table of reference and statement). An empty table is shown with the note that it does not establish compliance.
3. Outstanding information and follow-up (`debriefOutstanding`, a table of topic and detail).
4. Agreed next steps (`debriefNextSteps`).
5. IBKT internal assessment: written only by people (`application_debrief_assessments`). The reviewer and the date are set by the server. A new AI version never changes it.

The applicant overview is built from the record by `server/debrief/view.js`. Interviewer names are not stored, so the overview shows the call dates and the Case Owner.

## Versions

An AI debrief is an `ai_runs` row of kind `debrief`. It starts as a draft. A person accepts it (a new version) or discards it. Accepting does not write to the application columns (`noSave`). Every accepted run is a version. An update run receives the previous version and records what changed, what was clarified and what is still open (`debriefChanges`).

## Access

- Read: every signed-in Admin and Volunteer, section 5 included. Rescue Partners and fosters are refused.
- Make or update the debrief and write section 5: Admins and the application's Case Owner.

## Endpoints

- `GET /api/applications/:id/debrief`
- `POST /api/applications/:id/debrief/assessment`
- `GET /api/debriefs`

## Screens

The "Debrief" tab of the application page, and the read-only pages `/debriefs` and `/debriefs/:id` for volunteers.

## Deployment

Run `server/scripts/databaseSchema.js` again. It adds `debrief` to the `ai_runs_kind_check` constraint and creates `application_debrief_assessments`.
