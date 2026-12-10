import { Alert, Button, CircularProgress, Stack, Typography } from "@mui/material";

import SectionCard from "../../Common/SectionCard";
import useDateFormat from "../../../hooks/useDateFormat";
import useAiReview from "./AiReview/useAiReview";

// The brief for Mia (client brief, 30 Nov 2026: "Ready for Mia" with Ask Queenie's summary). One click asks the AI to
// write what Mia needs before the final approval: who the applicant is, the cat, what was said and what is still open.
// It gives no recommendation on approving. It is only a brief: it is kept with the run and changes nothing on the application. The
// newest one also shows on the Ready for Mia list.
function DecisionBriefCard({ application }) {
  const { formatDateTime } = useDateFormat();
  const ai = useAiReview(application.id);
  const latest = (ai.state?.runs ?? []).find((run) => run.kind === "decision_brief" && run.status === "accepted");

  return (
    <SectionCard title="Brief for Mia">
      <Stack spacing={2}>
        {latest ? (
          <>
            <Typography sx={{ whiteSpace: "pre-wrap" }}>{latest.output?.decisionBrief}</Typography>
            <Typography variant="caption" color="text.secondary">
              Written by {latest.createdBy?.name ?? "someone"} on {formatDateTime(new Date(latest.createdAt))}
              {ai.state?.mock ? " (sample text: the server is not connected to Claude)" : ""}. It does not update by itself: write it again after anything changes.
            </Typography>
          </>
        ) : (
          <Typography color="text.secondary">No brief yet. Write one when the cat is matched and the references are back.</Typography>
        )}

        {ai.error && <Alert severity="error">{ai.error}</Alert>}

        <Stack direction="row">
          <Button variant="outlined" onClick={() => ai.start("decision_brief")} disabled={ai.busy || !ai.state?.available}>
            {ai.busy ? <CircularProgress size={16} sx={{ color: "inherit" }} /> : latest ? "Write the brief again" : "Write the brief"}
          </Button>
        </Stack>
      </Stack>
    </SectionCard>
  );
}

export default DecisionBriefCard;
