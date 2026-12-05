import { useState } from "react";
import { Button, CircularProgress, Stack, Typography } from "@mui/material";

import AiDraftNotice from "../AiReview/AiDraftNotice";
import useAiReview from "../AiReview/useAiReview";

// "Review references with Ask Queenie": summarises what the referees said and flags anything that does not match the
// application or the calls. It makes a draft of the Reference notes and the Outcome that a person accepts or discards,
// like the other AI reviews. `onApplicationChange` receives the saved notes and outcome.
function ReferencesAiReview({ application, onApplicationChange }) {
  const ai = useAiReview(application.id, onApplicationChange);
  const [dialogOpen, setDialogOpen] = useState(false);

  async function run() {
    if (await ai.start("references_review")) setDialogOpen(true);
  }

  return (
    <Stack spacing={1.5} sx={{ mb: 2 }}>
      <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
        <Button variant="outlined" onClick={run} disabled={ai.busy || !ai.state?.available}>
          {ai.busy ? <CircularProgress size={16} sx={{ color: "inherit" }} /> : "Review references with AI"}
        </Button>

        <Typography variant="body2" color="text.secondary">
          {ai.state && !ai.state.available ? "The AI is not set up on this server." : "Summarises the references and flags what does not match. Needs at least one reference below."}
        </Typography>
      </Stack>

      {ai.error && !dialogOpen && (
        <Typography variant="body2" color="error">
          {ai.error}
        </Typography>
      )}

      <AiDraftNotice ai={ai} application={application} dialogOpen={dialogOpen} onDialogChange={setDialogOpen} />
    </Stack>
  );
}

export default ReferencesAiReview;
