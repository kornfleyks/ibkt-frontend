import { query } from "../database/db.js";

// Section 5 of the debrief, "IBKT internal assessment" (docs/debrief.md): the fields that only people fill in, one row for each
// application, in the application_debrief_assessments table (scripts/databaseSchema.js). The reviewer and the date are set from
// the person who saves, never typed. App-only: never sent to Monday. Every save is also logged with the old and new values.

export const ASSESSMENT_FIELDS = {
  observations: "Observations / considerations",
  concerns: "Concerns / further exploration",
  catSuitability: "Cat-specific suitability",
  decision: "Decision on progression",
  rationale: "Rationale and conditions",
};

function toAssessment(row) {
  return {
    observations: row.observations ?? "",
    concerns: row.concerns ?? "",
    catSuitability: row.cat_suitability ?? "",
    decision: row.decision ?? "",
    rationale: row.rationale ?? "",
    reviewer: row.reviewer_name ?? "",
    reviewedAt: new Date(row.reviewed_at).toISOString(),
  };
}

// The assessment, or null when nobody has filled it in.
export async function getAssessment(applicationId) {
  const { rows } = await query("select * from application_debrief_assessments where monday_item_id = $1", [Number(applicationId)]);

  return rows[0] ? toAssessment(rows[0]) : null;
}

// values: every key of ASSESSMENT_FIELDS (a string, empty allowed). Answers { before, after }, `before` null for the first save.
export async function saveAssessment({ applicationId, values, by }) {
  const before = await getAssessment(applicationId);
  const { rows } = await query(
    `insert into application_debrief_assessments (monday_item_id, observations, concerns, cat_suitability, decision, rationale, reviewer_id, reviewer_name, reviewed_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, now())
     on conflict (monday_item_id) do update
       set observations = excluded.observations, concerns = excluded.concerns, cat_suitability = excluded.cat_suitability,
           decision = excluded.decision, rationale = excluded.rationale, reviewer_id = excluded.reviewer_id,
           reviewer_name = excluded.reviewer_name, reviewed_at = now()
     returning *`,
    [
      Number(applicationId),
      values.observations || null,
      values.concerns || null,
      values.catSuitability || null,
      values.decision || null,
      values.rationale || null,
      by.id,
      by.name,
    ],
  );

  return { before, after: toAssessment(rows[0]) };
}
