import { useState } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, TextField } from "@mui/material";

import { LogoutIcon } from "../icons";
import { withdrawApplication } from "../../services/ActiveApplicationsService";

const REASON_MAX_LENGTH = 1000;

// "Withdrawn": the adopter pulls out at any stage (client brief, 30 Nov 2026). It asks for the reason, which is
// kept, archives the application and puts the cat back to Adoption Ready. `onWithdrawn` reloads the page.
function WithdrawApplicationButton({ applicationId, applicationName, onWithdrawn }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  function close() {
    if (saving) return;

    setOpen(false);
    setReason("");
    setError(null);
  }

  async function confirm() {
    setSaving(true);
    setError(null);

    try {
      await withdrawApplication(applicationId, reason);
      setOpen(false);
      setReason("");
      onWithdrawn?.();
    } catch (err) {
      setError(err.message || "The application could not be withdrawn.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button variant="outlined" color="warning" startIcon={<LogoutIcon />} onClick={() => setOpen(true)}>
        Withdrawn
      </Button>

      <Dialog open={open} onClose={close} fullWidth maxWidth="sm">
        <DialogTitle>Mark this application as withdrawn?</DialogTitle>

        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            {applicationName} is no longer going ahead. The application is archived and its cat goes back to Adoption Ready. The reason is kept on the application.
          </DialogContentText>

          <TextField
            label="Why was it withdrawn?"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            multiline
            minRows={3}
            fullWidth
            required
            autoFocus
            disabled={saving}
            slotProps={{ htmlInput: { maxLength: REASON_MAX_LENGTH } }}
          />

          {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        </DialogContent>

        <DialogActions>
          <Button onClick={close} disabled={saving}>
            Cancel
          </Button>

          <Button variant="contained" onClick={confirm} disabled={saving || !reason.trim()}>
            Withdraw
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

export default WithdrawApplicationButton;
