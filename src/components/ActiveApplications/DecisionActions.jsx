import { useState } from "react";
import {
  Alert,
  Button,
  Stack,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Tooltip,
} from "@mui/material";

import { updateAdoptionField } from "../../services/ActiveApplicationsService";

// Stage-transition buttons for an application. Each entry in `actions` is
// { stage, label, color, icon, confirmTitle, confirmDetail?, disabledReason? }: clicking asks for
// confirmation, then writes `stage` to the application's Adoption Stage.
// `disabledReason`: when set, every button is disabled and the reason shows
// as a tooltip on hover (e.g. no cat linked yet). An action's own
// `disabledReason` disables only that button.
function DecisionActions({ applicationId, applicationName, actions, onDecision, disabledReason = null }) {
  const [confirmAction, setConfirmAction] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function confirmDecision() {
    setSaving(true);
    setError(null);

    try {
      await updateAdoptionField(applicationId, "adoptionStage", confirmAction.stage);
      onDecision?.(confirmAction.stage);
      setConfirmAction(null);
    } catch (err) {
      // The server refuses an Approve that is not allowed; its sentence says why.
      setError(err.message || "The change could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Stack direction="row" spacing={1.5} sx={{ flexWrap: "wrap" }}>
        {/* Disabled buttons don't fire mouse events, so each sits in a span
            for the tooltip to attach to. No tooltip when enabled. */}
        {actions.map((action) => {
          const Icon = action.icon;
          const reason = action.disabledReason ?? disabledReason;

          return (
            <Tooltip key={action.stage} title={reason ?? ""} disableHoverListener={!reason}>
              <span>
                <Button
                  variant="outlined"
                  color={action.color}
                  startIcon={Icon ? <Icon /> : null}
                  disabled={Boolean(reason)}
                  onClick={() => {
                    setError(null);
                    setConfirmAction(action);
                  }}
                >
                  {action.label}
                </Button>
              </span>
            </Tooltip>
          );
        })}
      </Stack>

      <Dialog
        open={Boolean(confirmAction)}
        onClose={() => (!saving ? setConfirmAction(null) : null)}
      >
        <DialogTitle>{confirmAction?.confirmTitle}</DialogTitle>

        <DialogContent>
          <DialogContentText>
            {applicationName} will be marked as "{confirmAction?.stage}".
          </DialogContentText>

          {confirmAction?.confirmDetail && <DialogContentText sx={{ mt: 1 }}>{confirmAction.confirmDetail}</DialogContentText>}

          {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        </DialogContent>

        <DialogActions>
          <Button onClick={() => setConfirmAction(null)} disabled={saving}>
            Cancel
          </Button>

          <Button variant="contained" onClick={confirmDecision} disabled={saving}>
            Confirm
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

export default DecisionActions;
