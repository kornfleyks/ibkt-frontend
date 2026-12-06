import { useState } from "react";
import { useParams } from "react-router-dom";
import { Alert, Button, CircularProgress, Stack, Typography } from "@mui/material";

import AuthLayout from "../../layouts/AuthLayout/AuthLayout";
import { answerFlightDate } from "../../services/FlightsService";
import { INVALID_LINK, LinkMessage } from "./LinkShell";
import useLinkContext from "./useLinkContext";

const joinNames = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "your cat"));

// The proposed flight date, opened from the emailed link (client brief, 30 Nov 2026, section 5): one tap for yes or no. A no moves
// the cat to a later flight, so it asks once more before it is sent.
function FlightDatePage() {
  const { code } = useParams();
  const { state, context } = useLinkContext("flight-date", code);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  if (state === "loading") return <LinkMessage title="Flight date" loading />;
  if (state === "invalid") return <LinkMessage title="Flight date">{INVALID_LINK}</LinkMessage>;

  const names = joinNames(context.catNames);

  if (context.state === "stale") {
    return <LinkMessage title="Flight date">This question is out of date, for example because the date changed or the answer is already with us. If we sent you a newer email, please use the link in that one. Thank you.</LinkMessage>;
  }

  const answer = result?.answer ?? (context.state === "answered" ? context.answer : null);

  if (answer) {
    return (
      <LinkMessage title="Thank you">
        {answer === "yes" ? `Thank you. We have noted that ${context.dateLabel} works for ${names}.` : `Thank you for telling us. We will move ${names} to a later flight and be in touch.`}
      </LinkMessage>
    );
  }

  async function send(value) {
    setBusy(true);
    setError(null);

    try {
      setResult(await answerFlightDate(code, value));
    } catch (err) {
      setError(err.message || "We could not save your answer. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title="Does this date work?" width={520} brand="ibkt">
      <Stack spacing={3}>
        <Typography>
          We are planning the flight for <strong>{names}</strong> on <strong>{context.dateLabel}</strong>.
        </Typography>

        {error && <Alert severity="error">{error}</Alert>}

        {asking ? (
          <Stack spacing={2}>
            <Alert severity="warning">If you choose no, {names} moves to a later flight and we will be in touch about a new date.</Alert>
            <Button variant="contained" size="large" onClick={() => send("no")} disabled={busy}>
              {busy ? <CircularProgress size={22} sx={{ color: "inherit" }} /> : "Yes, move to a later flight"}
            </Button>
            <Button variant="outlined" size="large" onClick={() => setAsking(false)} disabled={busy}>
              Go back
            </Button>
          </Stack>
        ) : (
          <Stack spacing={2}>
            <Button variant="contained" size="large" onClick={() => send("yes")} disabled={busy}>
              {busy ? <CircularProgress size={22} sx={{ color: "inherit" }} /> : "Yes, that date works"}
            </Button>
            <Button variant="outlined" size="large" onClick={() => setAsking(true)} disabled={busy}>
              No, it does not work
            </Button>
          </Stack>
        )}
      </Stack>
    </AuthLayout>
  );
}

export default FlightDatePage;
