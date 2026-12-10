import { useCallback, useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Stack, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";

import useDateFormat from "../../hooks/useDateFormat";
import { BRINGER_LABEL } from "../../constants/flights";
import { getCountdown, setCountdownStep } from "../../services/FlightsService";

const asDate = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T00:00:00`) : null);

function daysText(days) {
  if (days === null || days === undefined) return "";
  if (days < 0) return "The flight has left";
  if (days === 0) return "Flight today";
  if (days === 1) return "1 day to go";

  return `${days} days to go`;
}

// The Rescue Partner's countdown to the flight (client brief, 30 Nov 2026, section 5): the passport, an optional vet check, the
// crate, the ministry check (from a week to 48 hours before) and who brings the cat. IBKT reminds the Rescue Partner of what is
// missing, and Mia sees the same list for every cat of the flight.
function FlightCountdown({ catId, catName }) {
  const { formatDate } = useDateFormat();
  const [view, setView] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setView(await getCountdown(catId));
      setError(null);
    } catch (err) {
      setError(err.message || "The countdown could not be loaded.");
    }
  }, [catId]);

  useEffect(() => {
    let cancelled = false;

    getCountdown(catId)
      .then((data) => !cancelled && setView(data))
      .catch((err) => !cancelled && setError(err.message || "The countdown could not be loaded."));

    return () => {
      cancelled = true;
    };
  }, [catId]);

  async function step(name, value = null, undo = false) {
    setBusy(true);
    setError(null);

    try {
      setView(await setCountdownStep(catId, name, value, undo));
    } catch (err) {
      setError(err.message || "That could not be saved.");
      load();
    } finally {
      setBusy(false);
    }
  }

  if (!view && !error) {
    return (
      <Stack sx={{ alignItems: "center", py: 2 }}>
        <CircularProgress size={22} />
      </Stack>
    );
  }

  let body;

  if (!view) {
    body = <Alert severity="error">{error}</Alert>;
  } else if (!view.onFlight) {
    body = <Alert severity="info">{view.waiting ? `${catName} is waiting for a later flight. ${view.waiting}` : `${catName} is not on a flight yet. The countdown appears here when Mia plans one.`}</Alert>;
  } else {
    const byKey = Object.fromEntries(view.items.map((item) => [item.key, item]));
    const missing = view.items.filter((item) => item.required && !item.done).length;

    body = (
      <Stack spacing={2}>
        <Box>
          <Typography sx={{ fontWeight: 600 }}>
            {view.flight.name}
            {view.flight.date ? `, ${formatDate(asDate(view.flight.date))}` : ""}
          </Typography>
          <Stack direction="row" spacing={1} sx={{ mt: 0.5, flexWrap: "wrap", rowGap: 1 }}>
            {view.flight.daysToFlight !== null && <Chip size="small" label={daysText(view.flight.daysToFlight)} />}
            <Chip
              size="small"
              color={view.proposal === "confirmed" ? "success" : "default"}
              label={view.proposal === "confirmed" ? "Date confirmed" : view.proposal === "asked" ? "Waiting for answers to the date" : "Date not sent yet"}
            />
            {view.collection && <Chip size="small" label={view.collection.answered ? "Collection chosen" : "Collection not chosen yet"} />}
          </Stack>
        </Box>

        {error && <Alert severity="error">{error}</Alert>}

        <Alert severity={missing === 0 ? "success" : "warning"}>{missing === 0 ? `Everything is ready for ${catName}.` : `${missing} thing${missing === 1 ? "" : "s"} still to do.`}</Alert>

        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: "flex-start" }}>
            <Chip size="small" label={byKey.passport.done ? "Done" : "To do"} color={byKey.passport.done ? "success" : "warning"} sx={{ minWidth: 64 }} />
            <Box sx={{ flex: 1 }}>
              <Typography sx={{ fontWeight: 600 }}>{byKey.passport.label}</Typography>
              {!byKey.passport.done && (
                <Typography variant="body2" color="text.secondary">
                  {byKey.passport.detail}
                </Typography>
              )}
            </Box>
            {!byKey.passport.done && (
              <Button size="small" component={RouterLink} to={`/rescuer/cats/${catId}/form`}>
                Open the cat form
              </Button>
            )}
          </Stack>

          <Stack direction="row" spacing={1.5} sx={{ alignItems: "flex-start" }}>
            <Chip size="small" label={byKey.vet.done ? (byKey.vet.detail === "Skipped." ? "Skipped" : "Done") : "Optional"} color={byKey.vet.done ? "success" : "default"} sx={{ minWidth: 64 }} />
            <Box sx={{ flex: 1 }}>
              <Typography sx={{ fontWeight: 600 }}>{byKey.vet.label}</Typography>
              <Typography variant="body2" color="text.secondary">
                A vet check just before the flight is up to you.
              </Typography>
            </Box>
            {byKey.vet.done ? (
              <Button size="small" disabled={busy} onClick={() => step("vet", null, true)}>
                Undo
              </Button>
            ) : (
              <Stack direction="row" spacing={1}>
                <Button size="small" variant="outlined" disabled={busy} onClick={() => step("vet", "done")}>
                  Done
                </Button>
                <Button size="small" disabled={busy} onClick={() => step("vet", "skipped")}>
                  Skip
                </Button>
              </Stack>
            )}
          </Stack>

          <Stack direction="row" spacing={1.5} sx={{ alignItems: "flex-start" }}>
            <Chip size="small" label={byKey.crate.done ? "Done" : "To do"} color={byKey.crate.done ? "success" : "warning"} sx={{ minWidth: 64 }} />
            <Box sx={{ flex: 1 }}>
              <Typography sx={{ fontWeight: 600 }}>{byKey.crate.label}</Typography>
              {!byKey.crate.done && (
                <Typography variant="body2" color="text.secondary">
                  {byKey.crate.detail}
                </Typography>
              )}
            </Box>
            <Button size="small" variant={byKey.crate.done ? "text" : "outlined"} disabled={busy} onClick={() => step("crate", null, byKey.crate.done)}>
              {byKey.crate.done ? "Undo" : "The crate has arrived"}
            </Button>
          </Stack>

          <Stack direction="row" spacing={1.5} sx={{ alignItems: "flex-start" }}>
            <Chip size="small" label={byKey.ministry.done ? "Done" : "To do"} color={byKey.ministry.done ? "success" : byKey.ministry.state === "overdue" ? "error" : "warning"} sx={{ minWidth: 64 }} />
            <Box sx={{ flex: 1 }}>
              <Typography sx={{ fontWeight: 600 }}>{byKey.ministry.label}</Typography>
              {!byKey.ministry.done && (
                <Typography variant="body2" color={byKey.ministry.state === "overdue" ? "error" : "text.secondary"}>
                  {byKey.ministry.detail}
                </Typography>
              )}
            </Box>
            <Button
              size="small"
              variant={byKey.ministry.done ? "text" : "outlined"}
              disabled={busy || (!byKey.ministry.done && ["not_open", "unknown"].includes(byKey.ministry.state))}
              onClick={() => step("ministry", null, byKey.ministry.done)}
            >
              {byKey.ministry.done ? "Undo" : "Ministry check done"}
            </Button>
          </Stack>

          <Stack direction="row" spacing={1.5} sx={{ alignItems: "flex-start" }}>
            <Chip size="small" label={byKey.notSedated.done ? "Done" : "To do"} color={byKey.notSedated.done ? "success" : "warning"} sx={{ minWidth: 64 }} />
            <Box sx={{ flex: 1 }}>
              <Typography sx={{ fontWeight: 600 }}>{byKey.notSedated.label}</Typography>
              {!byKey.notSedated.done && (
                <Typography variant="body2" color="text.secondary">
                  {byKey.notSedated.detail}
                </Typography>
              )}
            </Box>
            <Button size="small" variant={byKey.notSedated.done ? "text" : "outlined"} disabled={busy} onClick={() => step("notSedated", null, byKey.notSedated.done)}>
              {byKey.notSedated.done ? "Undo" : "Not sedated"}
            </Button>
          </Stack>

          <Stack spacing={1}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              <Chip size="small" label={byKey.bringer.done ? "Done" : "To do"} color={byKey.bringer.done ? "success" : "warning"} sx={{ minWidth: 64 }} />
              <Typography sx={{ fontWeight: 600 }}>{byKey.bringer.label}</Typography>
            </Stack>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={view.bringer}
              disabled={busy}
              onChange={(event, value) => (value ? step("bringer", value) : step("bringer", null, true))}
              sx={{ flexWrap: "wrap" }}
            >
              {Object.entries(BRINGER_LABEL).map(([key, label]) => (
                <ToggleButton key={key} value={key}>
                  {label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Stack>
        </Stack>

        {view.dropoffAt ? (
          <Alert severity="success">{catName} was handed over on {formatDate(new Date(view.dropoffAt))}.</Alert>
        ) : (
          <Stack direction="row">
            <Button variant="outlined" disabled={busy} onClick={() => step("dropoff")}>
              {catName} has been handed over
            </Button>
          </Stack>
        )}
      </Stack>
    );
  }

  return (
    <Card>
      <CardContent>
        <Typography variant="h6" component="h2" sx={{ mb: 2 }}>
          Flight countdown
        </Typography>
        {body}
      </CardContent>
    </Card>
  );
}

export default FlightCountdown;
