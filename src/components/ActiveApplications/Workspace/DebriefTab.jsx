import { useEffect, useState } from "react";
import { Alert, CircularProgress, Stack } from "@mui/material";

import DebriefView from "../../Debrief/DebriefView";
import DebriefControls from "../../Debrief/DebriefControls";
import { getDebrief } from "../../../services/DebriefService";

// The Debrief tab of the application page. Anyone who can open the application sees the debrief; Admins and the Case Owner
// also get the controls to make or update it (the view says which with `canEdit`).
function DebriefTab({ application }) {
  const [view, setView] = useState(null);
  const [error, setError] = useState(null);

  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    let cancelled = false;

    getDebrief(application.id)
      .then((data) => !cancelled && setView(data))
      .catch((err) => {
        console.error("Failed to load the debrief:", err);

        if (!cancelled) setError(err?.message || "Failed to load the debrief.");
      });

    return () => {
      cancelled = true;
    };
  }, [application.id, reloads]);

  if (error) return <Alert severity="error">{error}</Alert>;

  if (!view) {
    return (
      <Stack sx={{ alignItems: "center", py: 4 }}>
        <CircularProgress size={28} sx={{ color: "text.secondary" }} />
      </Stack>
    );
  }

  return (
    <DebriefView
      view={view}
      controls={view.canEdit ? <DebriefControls application={application} hasDebrief={view.versions.length > 0} onAccepted={() => setReloads((count) => count + 1)} /> : null}
      onAssessmentSaved={(assessment) => setView((current) => ({ ...current, assessment }))}
    />
  );
}

export default DebriefTab;
