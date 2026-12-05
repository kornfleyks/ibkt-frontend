import { useState } from "react";
import { Alert, Button, Stack, TextField } from "@mui/material";

import { LIST_QUESTIONS, LIST_ANSWER_MAX } from "../../constants/goingHome";

// The going-home list (Form D) as boxes to read and change, for the Rescue Partner and for IBKT staff. It keeps its own draft
// until "Save". `onSave(answers)` resolves when saved. Disabled once the list has gone to the adopter.
function ListEditor({ answers, onSave, disabled = false }) {
  const [draft, setDraft] = useState(() => ({ ...answers }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

  async function save() {
    setSaving(true);
    setError(null);
    setSaved(false);

    try {
      await onSave(draft);
      setSaved(true);
    } catch (err) {
      setError(err.message || "The list could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Stack spacing={2}>
      {LIST_QUESTIONS.map((question) => (
        <TextField
          key={question.key}
          label={question.label}
          helperText={question.subLabel}
          required={question.required}
          multiline
          minRows={2}
          value={draft[question.key] ?? ""}
          onChange={(event) => {
            setSaved(false);
            setDraft((current) => ({ ...current, [question.key]: event.target.value }));
          }}
          disabled={disabled || saving}
          slotProps={{ htmlInput: { maxLength: LIST_ANSWER_MAX } }}
        />
      ))}

      {error && <Alert severity="error">{error}</Alert>}
      {saved && <Alert severity="success">Saved.</Alert>}

      {!disabled && (
        <Stack direction="row">
          <Button variant="outlined" onClick={save} disabled={saving}>
            {saving ? "Saving..." : "Save changes"}
          </Button>
        </Stack>
      )}
    </Stack>
  );
}

export default ListEditor;
