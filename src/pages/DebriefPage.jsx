import { useEffect, useState } from "react";
import { Link as RouterLink, useParams } from "react-router-dom";
import { Alert, Button, CircularProgress, Stack, Typography } from "@mui/material";

import DebriefView from "../components/Debrief/DebriefView";
import { getDebrief } from "../services/DebriefService";

// The debrief of one applicant, for every Admin and Volunteer (Mia, 10 Dec 2026: volunteers pick up each other's cases). The
// page is read only apart from section 5 for those who may edit it. Rescue Partners never reach it.
function DebriefPage() {
  const { id } = useParams();
  const [view, setView] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    getDebrief(id)
      .then((data) => !cancelled && setView(data))
      .catch((err) => {
        console.error("Failed to load the debrief:", err);

        if (!cancelled) setError(err?.message || "Failed to load the debrief.");
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  if (error) return <Alert severity="error">{error}</Alert>;

  if (!view) {
    return (
      <Stack sx={{ alignItems: "center", py: 4 }}>
        <CircularProgress size={28} sx={{ color: "text.secondary" }} />
      </Stack>
    );
  }

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
        <Typography variant="h5" fontWeight={700}>
          {`Debrief: ${view.name}`}
        </Typography>
        <Stack direction="row" spacing={1}>
          <Button component={RouterLink} to="/debriefs" size="small">
            All debriefs
          </Button>
          {view.canEdit && (
            <Button component={RouterLink} to={`/active-applications/${view.applicationId}`} size="small" variant="outlined">
              Open the application
            </Button>
          )}
        </Stack>
      </Stack>

      <DebriefView view={view} onAssessmentSaved={(assessment) => setView((current) => ({ ...current, assessment }))} />
    </Stack>
  );
}

export default DebriefPage;
