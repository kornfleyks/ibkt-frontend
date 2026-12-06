import { useCallback, useEffect, useState } from "react";
import { Link as RouterLink, useParams } from "react-router-dom";
import { Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Stack, TextField, Typography } from "@mui/material";

import ListEditor from "../../components/GoingHome/ListEditor";
import FlightCountdown from "../../components/GoingHome/FlightCountdown";
import useDateFormat from "../../hooks/useDateFormat";
import { CRATE_TRAINING_GUIDANCE, LIST_STATUS } from "../../constants/goingHome";
import { confirmGoingHomeList, getGoingHome, saveGoingHomeList, sendListToFoster, startCrateTraining } from "../../services/GoingHomeService";

const asDate = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T00:00:00`) : null);

function Section({ title, children }) {
  return (
    <Card>
      <CardContent>
        <Typography variant="h6" component="h2" sx={{ mb: 2 }}>
          {title}
        </Typography>
        {children}
      </CardContent>
    </Card>
  );
}

// The Rescue Partner's page for a cat whose adoption is confirmed (client brief, 30 Nov 2026, section 4): the checklist that
// is due 2 weeks before the flight, crate training and the going-home list. The microchip number is never shown here.
function RescuerGoingHome() {
  const { id } = useParams();
  const { formatDate } = useDateFormat();
  const [view, setView] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [foster, setFoster] = useState({ name: "", email: "" });

  const load = useCallback(async () => {
    try {
      setView(await getGoingHome(id));
      setError(null);
    } catch (err) {
      setError(err.message || "The checklist could not be loaded.");
    }
  }, [id]);

  useEffect(() => {
    let cancelled = false;

    getGoingHome(id)
      .then((data) => !cancelled && setView(data))
      .catch((err) => !cancelled && setError(err.message || "The checklist could not be loaded."));

    return () => {
      cancelled = true;
    };
  }, [id]);

  async function act(work) {
    setBusy(true);
    setError(null);

    try {
      setView(await work());
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  if (error && !view) {
    return (
      <Stack spacing={2}>
        <Alert severity="info">{error}</Alert>
        <Button component={RouterLink} to="/rescuer" sx={{ alignSelf: "flex-start" }}>
          Back to my cats
        </Button>
      </Stack>
    );
  }

  if (!view) {
    return (
      <Stack sx={{ alignItems: "center", py: 4 }}>
        <CircularProgress size={28} />
      </Stack>
    );
  }

  if (!view.active) {
    return (
      <Stack spacing={2}>
        <Alert severity="info">This adoption is not confirmed yet. The checklist appears here as soon as it is.</Alert>
        <Button component={RouterLink} to="/rescuer" sx={{ alignSelf: "flex-start" }}>
          Back to my cats
        </Button>
      </Stack>
    );
  }

  const { list } = view;
  const locked = list.status === LIST_STATUS.SENT;
  const confirmed = list.status === LIST_STATUS.RESCUER_CONFIRMED || locked;
  const done = view.items.filter((item) => item.done).length;

  return (
    <Stack spacing={3}>
      <Box>
        <Button component={RouterLink} to="/rescuer" size="small" sx={{ mb: 1 }}>
          Back to my cats
        </Button>
        <Typography variant="h5" component="h1">
          {view.catName}: going home
        </Typography>
        <Typography color="text.secondary">
          {view.flight.date
            ? `Flight on ${formatDate(asDate(view.flight.date))}. The checklist is due on ${formatDate(asDate(view.dueDate))}, two weeks before.`
            : "The flight date is not set yet. The checklist is due two weeks before the flight, and we will tell you the date."}
        </Typography>
      </Box>

      {error && <Alert severity="error">{error}</Alert>}

      <Section title={`Checklist (${done} of ${view.items.length} done)`}>
        <Stack spacing={1.5}>
          {view.items.map((item) => (
            <Stack key={item.key} direction="row" spacing={1.5} sx={{ alignItems: "flex-start" }}>
              <Chip size="small" label={item.done ? "Done" : "To do"} color={item.done ? "success" : "warning"} sx={{ minWidth: 64 }} />
              <Box sx={{ flex: 1 }}>
                <Typography sx={{ fontWeight: 600 }}>{item.label}</Typography>
                {!item.done && item.detail && (
                  <Typography variant="body2" color="text.secondary">
                    {item.detail}
                  </Typography>
                )}
              </Box>
              {!item.done && item.where === "cat" && (
                <Button size="small" component={RouterLink} to={`/rescuer/cats/${view.catId}/form`}>
                  Open the cat form
                </Button>
              )}
            </Stack>
          ))}
        </Stack>
      </Section>

      <FlightCountdown catId={id} catName={view.catName} />

      <Section title="Crate training">
        <Stack spacing={1.5}>
          {CRATE_TRAINING_GUIDANCE.map((line) => (
            <Typography key={line} variant="body2">
              {line}
            </Typography>
          ))}

          {view.crate.startedAt ? (
            <Alert severity="success">
              Crate training started on {formatDate(new Date(view.crate.startedAt))}.{view.crate.note ? ` ${view.crate.note}` : ""}
            </Alert>
          ) : (
            <Stack spacing={1.5}>
              <TextField label="How is it going? (optional)" value={note} onChange={(event) => setNote(event.target.value)} multiline minRows={2} slotProps={{ htmlInput: { maxLength: 500 } }} />
              <Stack direction="row">
                <Button variant="contained" onClick={() => act(() => startCrateTraining(id, note))} disabled={busy}>
                  Crate training has started
                </Button>
              </Stack>
            </Stack>
          )}
        </Stack>
      </Section>

      <Section title="Going-home list">
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            The foster knows the cat best. Send them a link to fill in the list, check and correct their answers, then confirm it. IBKT checks it and
            sends it to the new family as a shopping list for the first day.
          </Typography>

          <Alert severity={locked ? "success" : confirmed ? "info" : "warning"}>{list.statusLabel}</Alert>

          {!confirmed && (
            <Stack spacing={1.5}>
              <Typography variant="subtitle2">{list.fosterEmail ? `Sent to ${list.fosterName}. Send it again or to someone else:` : "Send the list to the foster"}</Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                <TextField label="Foster's name" size="small" value={foster.name} onChange={(event) => setFoster({ ...foster, name: event.target.value })} />
                <TextField label="Foster's email" size="small" type="email" value={foster.email} onChange={(event) => setFoster({ ...foster, email: event.target.value })} />
                <Button variant="outlined" disabled={busy || !foster.name.trim() || !foster.email.trim()} onClick={() => act(() => sendListToFoster(id, foster.name, foster.email))}>
                  Send the link
                </Button>
              </Stack>
            </Stack>
          )}

          {/* A key makes the editor start again from the saved answers after the foster's changes arrive. */}
          <ListEditor
            key={`${list.status}-${list.fosterDoneAt ?? ""}`}
            answers={list.answers}
            disabled={locked}
            onSave={async (answers) => setView(await saveGoingHomeList(id, answers))}
          />

          {!locked && (
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <Button variant="contained" disabled={busy || confirmed} onClick={() => act(() => confirmGoingHomeList(id))}>
                {confirmed ? "Confirmed" : "Confirm the list"}
              </Button>
              <Typography variant="caption" color="text.secondary">
                Save your changes first. IBKT can still change the list after you confirm it.
              </Typography>
            </Stack>
          )}
        </Stack>
      </Section>

      <Button variant="text" onClick={load} sx={{ alignSelf: "flex-start" }}>
        Refresh
      </Button>
    </Stack>
  );
}

export default RescuerGoingHome;
