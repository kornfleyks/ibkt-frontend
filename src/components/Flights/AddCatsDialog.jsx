import { useEffect, useMemo, useState } from "react";
import { Alert, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Stack, Typography } from "@mui/material";

import { getEligibleCats } from "../../services/FlightsService";

// The cats whose adoption is approved and who are on no flight. A cat comes with the other cats of its adopter, because they
// travel together, so they are shown (and ticked) as one group.
// Mounted only while it is open, so each opening starts from a fresh list.
function AddCatsDialog({ onClose, onAdd }) {
  const [cats, setCats] = useState(null);
  const [picked, setPicked] = useState(() => new Set());
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;

    getEligibleCats()
      .then((data) => !cancelled && setCats(data))
      .catch((err) => !cancelled && setError(err.message || "The cats could not be loaded."));

    return () => {
      cancelled = true;
    };
  }, []);

  const groups = useMemo(() => {
    const byApplication = new Map();

    for (const cat of cats ?? []) byApplication.set(cat.applicationId, [...(byApplication.get(cat.applicationId) ?? []), cat]);

    return [...byApplication.values()];
  }, [cats]);

  function toggle(group) {
    setPicked((current) => {
      const next = new Set(current);
      const on = group.every((cat) => next.has(cat.catId));

      for (const cat of group) (on ? next.delete(cat.catId) : next.add(cat.catId));

      return next;
    });
  }

  async function add() {
    setBusy(true);
    setError(null);

    try {
      await onAdd([...picked]);
      onClose();
    } catch (err) {
      setError(err.message || "The cats could not be added.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Add cats to the flight</DialogTitle>
      <DialogContent>
        <Stack spacing={1}>
          <Typography variant="body2" color="text.secondary">
            Only cats whose adoption is approved appear here. Cats of the same adopter go together.
          </Typography>

          {error && <Alert severity="error">{error}</Alert>}

          {!cats && !error && (
            <Stack sx={{ alignItems: "center", py: 2 }}>
              <CircularProgress size={24} />
            </Stack>
          )}

          {cats && groups.length === 0 && <Alert severity="info">No approved adoption is waiting for a flight.</Alert>}

          {groups.map((group) => (
            <FormControlLabel
              key={group[0].applicationId}
              control={<Checkbox checked={group.every((cat) => picked.has(cat.catId))} onChange={() => toggle(group)} />}
              label={
                <Stack>
                  <Typography sx={{ fontWeight: 600 }}>{group.map((cat) => cat.catName).join(" and ")}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Adopter: {group[0].adopterName}
                    {group.some((cat) => cat.waiting) ? ". Waiting for a later flight." : ""}
                  </Typography>
                </Stack>
              }
            />
          ))}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button variant="contained" onClick={add} disabled={busy || picked.size === 0}>
          Add to the flight
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default AddCatsDialog;
