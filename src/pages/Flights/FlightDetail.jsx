import { useCallback, useEffect, useState } from "react";
import { Link as RouterLink, useParams } from "react-router-dom";
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack } from "@mui/material";

import PageHeader from "../../components/PageHeader";
import StatusTag from "../../components/Common/StatusTag";
import useDateFormat from "../../hooks/useDateFormat";
import FlightInfoCard from "../../components/Flights/FlightInfoCard";
import FlightCatsCard from "../../components/Flights/FlightCatsCard";
import FlightEmailsCard from "../../components/Flights/FlightEmailsCard";
import AddCatsDialog from "../../components/Flights/AddCatsDialog";
import CatStepsDialog from "../../components/Flights/CatStepsDialog";
import { FLIGHT_STATUS, FLIGHT_STATUS_LABEL, FLIGHT_KIND_LABEL } from "../../constants/flights";
import {
  addCatsToFlight,
  changeFlight,
  collectionForApplication,
  downloadFlightSheet,
  getFlight,
  removeCatFromFlight,
  sendCollectionForms,
  sendFlightDate,
  sendFlightDayEmails,
  setCatStep,
  setFlightStatus,
} from "../../services/FlightsService";

const TONE = { planning: "butter", dates_sent: "lavender", booked: "sage", departed: "sage", landed: "gold", cancelled: "peach" };

// What an action that sends emails did, as a sentence for the page: how many went, who could not be emailed and why.
function summary(what, result) {
  const lines = [];
  const sent = result.sent ?? 0;

  lines.push(`${what}: ${sent} email${sent === 1 ? "" : "s"} sent.`);

  for (const item of result.failed ?? []) lines.push(`Not sent to ${item.party ?? item.adopterName} for ${item.catName ?? ""}: ${item.error}`.replace(" for :", ":"));
  for (const item of result.noEmail ?? []) lines.push(`No email address for the ${item.party.toLowerCase()} of ${item.catName}.`);
  for (const item of result.needRegion ?? []) lines.push(`${item.adopterName}: the address does not say England or Scotland. Open the cat's details and choose the country.`);

  return { severity: (result.failed ?? []).length > 0 ? "warning" : "success", lines };
}

// A flight (client brief, 30 Nov 2026, section 5): its details, the cats and where each one stands, and the emails. Mia sets the
// date and adds the cats, sends the date, books the flight, and moves it to on its way and landed.
function FlightDetail() {
  const { id } = useParams();
  const { formatDateString } = useDateFormat();
  const [view, setView] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [stepsCatId, setStepsCatId] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const load = useCallback(async () => {
    try {
      setView(await getFlight(id));
      setError(null);
    } catch (err) {
      setError(err.message || "The flight could not be loaded.");
    }
  }, [id]);

  useEffect(() => {
    let cancelled = false;

    getFlight(id)
      .then((data) => !cancelled && setView(data))
      .catch((err) => !cancelled && setError(err.message || "The flight could not be loaded."));

    return () => {
      cancelled = true;
    };
  }, [id]);

  // Runs an action that answers the new view (or { view, ... }) and shows what it did.
  async function act(work, report) {
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      const result = await work();

      setView(result.view ?? result);
      if (report) setNotice(report(result));
    } catch (err) {
      setError(err.message || "That could not be done.");
      load();
    } finally {
      setBusy(false);
    }
  }

  if (error && !view) {
    return (
      <Stack spacing={2}>
        <Alert severity="error">{error}</Alert>
        <Button component={RouterLink} to="/flights" sx={{ alignSelf: "flex-start" }}>
          Back to flights
        </Button>
      </Stack>
    );
  }

  if (!view) {
    return (
      <Stack sx={{ alignItems: "center", py: 6 }}>
        <CircularProgress />
      </Stack>
    );
  }

  const { flight, cats } = view;
  const open = [FLIGHT_STATUS.PLANNING, FLIGHT_STATUS.DATES_SENT, FLIGHT_STATUS.BOOKED].includes(flight.status);
  const stepsCat = cats.find((cat) => cat.catId === stepsCatId) ?? null;
  const unconfirmed = cats.filter((cat) => cat.proposal !== "confirmed").length;

  const moves = {
    [FLIGHT_STATUS.PLANNING]: [{ to: "booked", label: "Mark as booked", text: `This marks the flight as booked and sends the settling-in guide to the adopters (${new Set(cats.map((cat) => cat.applicationId)).size}).${unconfirmed > 0 ? ` ${unconfirmed} cat${unconfirmed === 1 ? " has" : "s have"} not had every answer to the date yet.` : ""}` }],
    [FLIGHT_STATUS.BOOKED]: [{ to: "departed", label: "Mark as on their way", text: "This sends the on-their-way email to the adopters, with the flight number and tracker." }],
    [FLIGHT_STATUS.DEPARTED]: [{ to: "landed", label: "Mark as landed", text: "This sends the landed email to the adopters and sets the Travel record to Completed." }],
  };

  moves[FLIGHT_STATUS.DATES_SENT] = moves[FLIGHT_STATUS.PLANNING];

  const next = moves[flight.status] ?? [];

  return (
    <Stack spacing={3}>
      <PageHeader
        title={flight.name}
        subtitle={`${FLIGHT_KIND_LABEL[flight.kind]}${flight.flightDate ? `, ${formatDateString(flight.flightDate)}` : ", no date yet"}`}
        actions={
          <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1 }}>
            <StatusTag label={FLIGHT_STATUS_LABEL[flight.status]} tone={TONE[flight.status]} />
            <Button variant="outlined" onClick={() => downloadFlightSheet(flight.id).catch((err) => setError(err.message))} disabled={cats.length === 0}>
              Export the agent's sheet
            </Button>
            {next.map((move) => (
              <Button key={move.to} variant="contained" disabled={busy} onClick={() => setConfirm({ title: move.label, text: move.text, run: () => act(() => setFlightStatus(flight.id, move.to), (r) => summary(move.label, r.emails ?? {})) })}>
                {move.label}
              </Button>
            ))}
            {open && (
              <Button color="error" disabled={busy} onClick={() => setConfirm({ title: "Cancel the flight", text: "The cats go to the list of cats waiting for a later flight, and the Case Owners are told. This cannot be undone.", run: () => act(() => setFlightStatus(flight.id, "cancelled")) })}>
                Cancel the flight
              </Button>
            )}
          </Stack>
        }
      />

      <Button component={RouterLink} to="/flights" size="small" sx={{ alignSelf: "flex-start", mt: -2 }}>
        Back to flights
      </Button>

      {error && <Alert severity="error">{error}</Alert>}

      {notice && (
        <Alert severity={notice.severity} onClose={() => setNotice(null)}>
          {notice.lines.map((line) => (
            <Box key={line}>{line}</Box>
          ))}
        </Alert>
      )}

      <FlightInfoCard
        key={JSON.stringify([flight.name, flight.flightDate, flight.arrivalDate, flight.agent, flight.flightNumber, flight.departureAirport, flight.arrivalAirport, flight.trackerUrl, flight.notes])}
        flight={flight}
        editable={open}
        onSave={async (changes) => {
          const result = await changeFlight(flight.id, changes);

          setView(result.view);
          setNotice(result.dateChanged && result.asked ? { severity: "warning", lines: ["The date changed, so the earlier answers were cleared. Send the new date to everyone again."] } : null);
        }}
      />

      <FlightCatsCard
        cats={cats}
        editable={open}
        onAdd={() => setAddOpen(true)}
        onRemove={(cat) => setConfirm({ title: `Remove ${cat.catName}`, text: `${cat.catName} and the other cats of ${cat.adopterName} come off this flight. They do not go on the waiting list.`, run: () => act(() => removeCatFromFlight(flight.id, cat.catId)) })}
        onOpen={(cat) => setStepsCatId(cat.catId)}
      />

      <FlightEmailsCard
        flight={flight}
        cats={cats}
        busy={busy}
        onSendDate={(again) => act(() => sendFlightDate(flight.id, again), (r) => summary("Proposed date", r))}
        onCollection={() => act(() => sendCollectionForms(flight.id), (r) => summary("Collection form", r))}
        onDayEmail={(kind) => act(() => sendFlightDayEmails(flight.id, kind), (r) => summary("Emails", r.emails))}
      />

      {addOpen && <AddCatsDialog onClose={() => setAddOpen(false)} onAdd={async (catIds) => setView(await addCatsToFlight(flight.id, catIds))} />}

      <CatStepsDialog
        key={stepsCatId ?? "none"}
        cat={stepsCat}
        onClose={() => setStepsCatId(null)}
        onStep={async (catId, step, value, undo) => setView(await setCatStep(flight.id, catId, step, value, undo))}
        onCollection={async (applicationId, body) => setView(await collectionForApplication(flight.id, applicationId, body))}
      />

      <Dialog open={Boolean(confirm)} onClose={() => setConfirm(null)}>
        <DialogTitle>{confirm?.title}</DialogTitle>
        <DialogContent>
          <DialogContentText>{confirm?.text}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(null)}>Not now</Button>
          <Button
            variant="contained"
            onClick={() => {
              const { run } = confirm;

              setConfirm(null);
              run();
            }}
          >
            Confirm
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

export default FlightDetail;
