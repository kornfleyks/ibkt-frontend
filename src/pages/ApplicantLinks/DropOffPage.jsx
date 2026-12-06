import { useState } from "react";
import { useParams } from "react-router-dom";
import { Alert, Button, CircularProgress, Stack, Typography } from "@mui/material";

import AuthLayout from "../../layouts/AuthLayout/AuthLayout";
import { confirmHandOver } from "../../services/FlightsService";
import { INVALID_LINK, LinkMessage } from "./LinkShell";
import useLinkContext from "./useLinkContext";

// The foster's tap on flight day (client brief, 30 Nov 2026, section 5): the cat has been handed over. Mia and the Case Owner
// are told. It can be tapped only once.
function DropOffPage() {
  const { code } = useParams();
  const { state, context } = useLinkContext("drop-off", code);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  if (state === "loading") return <LinkMessage title="Flight day" loading />;
  if (state === "invalid") return <LinkMessage title="Flight day">{INVALID_LINK}</LinkMessage>;

  if (done || context.done) return <LinkMessage title="Thank you">We know that {context.catName} has been handed over. Thank you for everything you did.</LinkMessage>;

  async function confirm() {
    setBusy(true);
    setError(null);

    try {
      await confirmHandOver(code);
      setDone(true);
    } catch (err) {
      setError(err.message || "We could not save that. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title="Flight day" width={520} brand="ibkt">
      <Stack spacing={3}>
        <Typography>
          {context.catName} flies on <strong>{context.dateLabel}</strong>. Tap the button when {context.catName} has been handed over, so we know they are safely on their way.
        </Typography>

        {error && <Alert severity="error">{error}</Alert>}

        <Button variant="contained" size="large" onClick={confirm} disabled={busy}>
          {busy ? <CircularProgress size={22} sx={{ color: "inherit" }} /> : `${context.catName} has been handed over`}
        </Button>
      </Stack>
    </AuthLayout>
  );
}

export default DropOffPage;
