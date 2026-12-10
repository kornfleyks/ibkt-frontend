import { useEffect, useState } from "react";
import { Alert, Button, Checkbox, FormControlLabel, Stack, TextField, Typography } from "@mui/material";

import useDateFormat from "../../../../hooks/useDateFormat";
import { getHomeVisit, saveHomeVisit } from "../../../../services/ScreeningService";

const today = () => new Date().toISOString().slice(0, 10);

// The home video is the standard home assessment. When a visit was done in person as well, or instead, staff record it
// here with its date and a short note (server/homeVisit/).
function HomeVisitNote({ applicationId }) {
  const { formatDate } = useDateFormat();
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState(null);
  const [done, setDone] = useState(false);
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  function show(visit) {
    setSaved(visit);
    setDone(Boolean(visit));
    setDate(visit?.visitedOn ?? "");
    setNote(visit?.note ?? "");
  }

  useEffect(() => {
    let cancelled = false;

    getHomeVisit(applicationId)
      .then((visit) => {
        if (cancelled) return;

        show(visit);
        setLoaded(true);
      })
      .catch((err) => {
        console.error("Failed to load the home visit note:", err);
        if (!cancelled) setLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [applicationId]);

  async function save() {
    setSaving(true);
    setError(null);

    try {
      show(await saveHomeVisit(applicationId, { visitedOn: done ? date : "", note }));
    } catch (err) {
      setError(err?.message || "The home visit note could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  if (!loaded) return null;

  const unchanged = done === Boolean(saved) && (!done || (date === saved?.visitedOn && note === (saved?.note ?? "")));

  return (
    <Stack spacing={1.5}>
      <Typography sx={{ fontWeight: 600 }}>Visit in person</Typography>

      {error && <Alert severity="error">{error}</Alert>}

      <FormControlLabel control={<Checkbox checked={done} onChange={(event) => setDone(event.target.checked)} />} label="A home visit was done in person" />

      {done && (
        <>
          <TextField
            label="Date of the visit"
            type="date"
            size="small"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: today() } }}
            sx={{ maxWidth: 220 }}
          />
          <TextField label="Note" size="small" multiline minRows={2} value={note} onChange={(event) => setNote(event.target.value)} slotProps={{ htmlInput: { maxLength: 2000 } }} />
        </>
      )}

      <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
        <Button variant="outlined" size="small" disabled={saving || unchanged || (done && !date)} onClick={save}>
          Save
        </Button>
        {saved && (
          <Typography variant="body2" color="text.secondary">
            Recorded by {saved.updatedBy || "a team member"} on {formatDate(saved.updatedAt)}.
          </Typography>
        )}
      </Stack>
    </Stack>
  );
}

export default HomeVisitNote;
