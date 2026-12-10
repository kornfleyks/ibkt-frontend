import { useState } from "react";
import { Alert, Button, Stack, TextField, Typography } from "@mui/material";

import useDateFormat from "../../hooks/useDateFormat";
import { saveDebriefAssessment } from "../../services/DebriefService";

// The fields of section 5, as in the template. The AI never fills them.
const ASSESSMENT_FIELDS = [
  ["observations", "Observations / considerations"],
  ["concerns", "Concerns / further exploration"],
  ["catSuitability", "Cat-specific suitability"],
  ["decision", "Decision on progression"],
  ["rationale", "Rationale and conditions"],
];

const valuesOf = (assessment) => Object.fromEntries(ASSESSMENT_FIELDS.map(([key]) => [key, assessment?.[key] ?? ""]));

// Section 5, "IBKT internal assessment": for an authorised IBKT team member to complete. Everyone who can read the debrief sees
// it. Only Admins and the application's Case Owner (`canEdit`) can change it. The reviewer and the date are set when saving.
function AssessmentForm({ applicationId, assessment, canEdit, onSaved }) {
  const { formatDateTime } = useDateFormat();
  const [values, setValues] = useState(() => valuesOf(assessment));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const unchanged = ASSESSMENT_FIELDS.every(([key]) => values[key] === (assessment?.[key] ?? ""));

  async function save() {
    setSaving(true);
    setError(null);

    try {
      onSaved(await saveDebriefAssessment(applicationId, values));
    } catch (err) {
      setError(err?.message || "The assessment could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Stack spacing={2}>
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
        5. IBKT internal assessment
      </Typography>
      <Typography variant="body2" color="text.secondary">
        For completion by an authorised IBKT team member only. The AI never fills in these fields.
      </Typography>

      {error && <Alert severity="error">{error}</Alert>}

      <Typography variant="body2">{assessment ? `Reviewer and review date: ${assessment.reviewer || "a team member"}, ${formatDateTime(new Date(assessment.reviewedAt))}` : "Reviewer and review date: not completed yet"}</Typography>

      {ASSESSMENT_FIELDS.map(([key, label]) => (
        <TextField
          key={key}
          label={label}
          multiline
          minRows={2}
          size="small"
          value={values[key]}
          onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))}
          disabled={!canEdit || saving}
          slotProps={{ htmlInput: { maxLength: 5000 } }}
        />
      ))}

      {canEdit ? (
        <Stack direction="row">
          <Button variant="contained" onClick={save} disabled={saving || unchanged}>
            Save assessment
          </Button>
        </Stack>
      ) : (
        <Typography variant="caption" color="text.secondary">
          Only an Admin or the application's Case Owner can complete this section.
        </Typography>
      )}
    </Stack>
  );
}

export default AssessmentForm;
