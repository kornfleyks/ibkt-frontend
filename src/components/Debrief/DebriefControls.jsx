import { useState } from "react";
import { Alert, Button, Chip, CircularProgress, Stack, Typography } from "@mui/material";

import SectionCard from "../Common/SectionCard";
import AiDraftNotice from "../ActiveApplications/Workspace/AiReview/AiDraftNotice";
import useAiReview from "../ActiveApplications/Workspace/AiReview/useAiReview";

// Make or update the debrief: one click asks the AI to write sections 1 to 4 from every call, both forms, the references and the
// cat's record. It makes a draft that a person reads and accepts or discards. For Admins and the application's Case Owner only,
// because the AI state route refuses everyone else. `onAccepted` reloads the debrief.
function DebriefControls({ application, hasDebrief, onAccepted }) {
  const ai = useAiReview(application.id, onAccepted);
  const [dialogOpen, setDialogOpen] = useState(false);

  async function run() {
    if (await ai.start("debrief")) setDialogOpen(true);
  }

  return (
    <SectionCard>
      <Stack spacing={2}>
        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <Typography variant="h6" fontWeight={600}>
              {hasDebrief ? "Update the debrief" : "Make the debrief"}
            </Typography>
            {ai.state?.mock && <Chip label="Mock AI" size="small" color="warning" variant="outlined" />}
          </Stack>

          <Button variant="contained" onClick={run} disabled={ai.busy || !ai.state?.available}>
            {ai.busy ? <CircularProgress size={16} sx={{ color: "inherit" }} /> : hasDebrief ? "Update debrief with AI" : "Make debrief with AI"}
          </Button>
        </Stack>

        <Typography variant="body2" color="text.secondary">
          The AI records what was said, checks what is missing and flags only documented non-alignment. It gives no score, risk level or recommendation. Add the call transcripts on the Screening tab first. Each accepted version is kept.
        </Typography>

        {ai.state && !ai.state.available && <Alert severity="info">AI reviews aren't set up on this server yet.</Alert>}
        {ai.error && !dialogOpen && <Alert severity="error">{ai.error}</Alert>}

        <AiDraftNotice ai={ai} application={application} dialogOpen={dialogOpen} onDialogChange={setDialogOpen} />
      </Stack>
    </SectionCard>
  );
}

export default DebriefControls;
