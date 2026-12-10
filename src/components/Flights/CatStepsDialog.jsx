import { useState } from "react";
import { Alert, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";

import { BRINGER_LABEL, COLLECTION_OPTIONS, COLLECTION_REGION_LABEL } from "../../constants/flights";

// A cat of a flight, for staff: the countdown steps a Rescue Partner normally ticks, the hand-over, and how the adopter will collect
// the cat. Staff can set any step, also when the Rescue Partner has not, and the ministry check at any time.
function CatStepsDialog({ cat, onClose, onStep, onCollection }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [region, setRegion] = useState(cat?.collection?.region ?? "");
  const [choice, setChoice] = useState("");

  if (!cat) return null;

  const byKey = Object.fromEntries(cat.countdown.map((item) => [item.key, item]));

  async function run(work) {
    setBusy(true);
    setError(null);

    try {
      await work();
    } catch (err) {
      setError(err.message || "That could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  const stepButton = (key, label, step = key) => (
    <Button size="small" variant={byKey[key].done ? "text" : "outlined"} disabled={busy} onClick={() => run(() => onStep(cat.catId, step, null, byKey[key].done))}>
      {byKey[key].done ? "Undo" : label}
    </Button>
  );

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{cat.catName}: countdown and collection</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}

          <Stack spacing={1.5}>
            {cat.countdown.map((item) => (
              <Stack key={item.key} direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
                <Chip size="small" label={item.done ? "Done" : item.required ? "To do" : "Optional"} color={item.done ? "success" : item.required ? "warning" : "default"} sx={{ minWidth: 72 }} />
                <Stack sx={{ flex: 1 }}>
                  <Typography sx={{ fontWeight: 600 }}>{item.label}</Typography>
                  {item.detail && (
                    <Typography variant="body2" color="text.secondary">
                      {item.detail}
                    </Typography>
                  )}
                </Stack>
                {item.key === "crate" && stepButton("crate", "Crate delivered")}
                {item.key === "ministry" && stepButton("ministry", "Ministry check done")}
                {item.key === "notSedated" && stepButton("notSedated", "Confirm not sedated")}
                {item.key === "vet" &&
                  (item.done ? (
                    stepButton("vet", "")
                  ) : (
                    <Stack direction="row" spacing={1}>
                      <Button size="small" variant="outlined" disabled={busy} onClick={() => run(() => onStep(cat.catId, "vet", "done"))}>
                        Done
                      </Button>
                      <Button size="small" disabled={busy} onClick={() => run(() => onStep(cat.catId, "vet", "skipped"))}>
                        Skip
                      </Button>
                    </Stack>
                  ))}
              </Stack>
            ))}
          </Stack>

          <ToggleButtonGroup exclusive size="small" value={cat.bringer} disabled={busy} onChange={(event, value) => run(() => (value ? onStep(cat.catId, "bringer", value) : onStep(cat.catId, "bringer", null, true)))} sx={{ flexWrap: "wrap" }}>
            {Object.entries(BRINGER_LABEL).map(([key, label]) => (
              <ToggleButton key={key} value={key}>
                {label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>

          {cat.dropoffAt ? (
            <Alert severity="success">Handed over on {new Date(cat.dropoffAt).toLocaleDateString("en-GB")}.</Alert>
          ) : (
            <Stack direction="row">
              <Button variant="outlined" disabled={busy} onClick={() => run(() => onStep(cat.catId, "dropoff"))}>
                Mark as handed over
              </Button>
            </Stack>
          )}

          <Divider />

          <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
            How the adopter collects
          </Typography>

          {cat.collection?.choice ? (
            <Alert severity="success">
              {COLLECTION_REGION_LABEL[cat.collection.region]}: {cat.collection.label}
              {cat.collection.note ? `. Note: ${cat.collection.note}` : ""}
            </Alert>
          ) : (
            <Alert severity="info">{cat.collection?.sentAt ? "The form was sent. No answer yet." : "Not asked yet."}</Alert>
          )}

          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
            <TextField select size="small" label="Country" value={region} onChange={(event) => { setRegion(event.target.value); setChoice(""); }} sx={{ minWidth: 160 }}>
              <MenuItem value="">From the address</MenuItem>
              {Object.entries(COLLECTION_REGION_LABEL).map(([key, label]) => (
                <MenuItem key={key} value={key}>
                  {label}
                </MenuItem>
              ))}
            </TextField>
            <TextField select size="small" label="Option" value={choice} onChange={(event) => setChoice(event.target.value)} sx={{ flex: 1 }}>
              {(COLLECTION_OPTIONS[region] ?? []).map((option) => (
                <MenuItem key={option.key} value={option.key} sx={{ whiteSpace: "normal" }}>
                  {option.label}
                </MenuItem>
              ))}
            </TextField>
          </Stack>

          <Stack direction="row" spacing={1.5} sx={{ flexWrap: "wrap", rowGap: 1 }}>
            <Button variant="outlined" disabled={busy} onClick={() => run(() => onCollection(cat.applicationId, { action: "send", region: region || undefined }))}>
              Email the form to the adopter
            </Button>
            <Button variant="outlined" disabled={busy || !region || !choice} onClick={() => run(() => onCollection(cat.applicationId, { action: "set", region, choice }))}>
              Save the choice for them
            </Button>
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default CatStepsDialog;
