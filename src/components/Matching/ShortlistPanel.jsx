import { useState } from "react";
import { Alert, Box, Button, CircularProgress, Stack, Typography } from "@mui/material";

import { askMatchShortlist } from "../../services/ApplicantFlowService";

// Ask Queenie's shortlist (client brief, 30 Nov 2026): up to 3 cats that suit the applicant, each with a reason and the
// honest point to check. It only suggests. "Choose" selects the cat in the list below, and a person still confirms the
// match with its confidence.
function ShortlistPanel({ applicationId, disabled, isAvailable, onChoose }) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function ask() {
    setBusy(true);
    setError(null);

    try {
      setResult(await askMatchShortlist(applicationId));
    } catch (err) {
      setError(err.message || "The shortlist could not be made.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack spacing={1.5}>
      <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
        <Button variant="outlined" onClick={ask} disabled={disabled || busy}>
          {busy ? <CircularProgress size={16} sx={{ color: "inherit" }} /> : result ? "Ask Queenie again" : "Ask Queenie for a shortlist"}
        </Button>
        <Typography variant="body2" color="text.secondary">
          Suggests up to 3 cats and says why. You choose.
        </Typography>
      </Stack>

      {error && <Alert severity="error">{error}</Alert>}

      {result && (
        <Stack spacing={1}>
          {result.mock && <Alert severity="warning">Sample suggestions: the server is not connected to Claude.</Alert>}

          {result.shortlist.length === 0 && <Alert severity="info">{result.note || "Ask Queenie found no cat that fits."}</Alert>}

          {result.shortlist.map((entry, index) => (
            <Box key={entry.catId} sx={{ p: 1.5, border: 1, borderColor: "divider", borderRadius: 1 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "space-between" }}>
                <Typography variant="subtitle2">
                  {index + 1}. {entry.catName}
                  {entry.catIds?.length > 1 ? " (bonded, go together)" : ""}
                </Typography>
                <Button size="small" onClick={() => onChoose(entry.catId)} disabled={disabled || !isAvailable(entry.catId)}>
                  {isAvailable(entry.catId) ? "Choose" : "Not available now"}
                </Button>
              </Stack>
              <Typography variant="body2" sx={{ mt: 0.5 }}>
                {entry.reason}
              </Typography>
              {entry.watchOut && (
                <Typography variant="body2" color="warning.main" sx={{ mt: 0.5 }}>
                  To check: {entry.watchOut}
                </Typography>
              )}
            </Box>
          ))}

          {result.shortlist.length > 0 && result.note && (
            <Typography variant="caption" color="text.secondary">
              {result.note}
            </Typography>
          )}
        </Stack>
      )}
    </Stack>
  );
}

export default ShortlistPanel;
