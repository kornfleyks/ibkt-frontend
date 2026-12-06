import { useState } from "react";
import { Alert, Button, Grid, Stack, TextField } from "@mui/material";

import SectionCard from "../Common/SectionCard";
import { FLIGHT_FIELDS_MAX } from "../../constants/flights";

const FIELDS = ["name", "flightDate", "arrivalDate", "agent", "flightNumber", "departureAirport", "arrivalAirport", "trackerUrl", "notes"];

// The details of a flight. Saving copies the date, flight number and airports to the Travel record of every cat on it. A changed
// date clears the answers, because they were about the old date.
function FlightInfoCard({ flight, editable, onSave }) {
  const [values, setValues] = useState(() => Object.fromEntries(FIELDS.map((key) => [key, flight[key] ?? ""])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const changed = FIELDS.filter((key) => (values[key] ?? "") !== (flight[key] ?? ""));
  const set = (key) => (event) => setValues((current) => ({ ...current, [key]: event.target.value }));

  async function save() {
    setBusy(true);
    setError(null);

    try {
      await onSave(Object.fromEntries(changed.map((key) => [key, values[key] === "" ? null : values[key]])));
    } catch (err) {
      setError(err.message || "The flight could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  const field = (key, label, extra = {}) => (
    <Grid size={{ xs: 12, sm: extra.wide ? 12 : 6, md: extra.wide ? 12 : 4 }}>
      <TextField fullWidth size="small" label={label} value={values[key]} onChange={set(key)} disabled={!editable || busy} slotProps={{ htmlInput: { maxLength: extra.max }, inputLabel: extra.date ? { shrink: true } : undefined }} {...(extra.date ? { type: "date" } : {})} {...(extra.multiline ? { multiline: true, minRows: 2 } : {})} />
    </Grid>
  );

  return (
    <SectionCard title="Flight details">
      <Stack spacing={2}>
        {error && <Alert severity="error">{error}</Alert>}

        <Grid container spacing={2}>
          {field("name", "Name", { max: FLIGHT_FIELDS_MAX.name })}
          {field("flightDate", "Flight date", { date: true })}
          {field("arrivalDate", "Arrival date", { date: true })}
          {field("agent", "Transport agent", { max: FLIGHT_FIELDS_MAX.agent })}
          {field("flightNumber", "Flight number", { max: FLIGHT_FIELDS_MAX.flightNumber })}
          {field("departureAirport", "Departure airport", { max: FLIGHT_FIELDS_MAX.airport })}
          {field("arrivalAirport", "Arrival airport", { max: FLIGHT_FIELDS_MAX.airport })}
          {field("trackerUrl", "Tracker link (https://...)", { max: FLIGHT_FIELDS_MAX.url, wide: true })}
          {field("notes", "Notes", { max: FLIGHT_FIELDS_MAX.notes, wide: true, multiline: true })}
        </Grid>

        {editable && (
          <Stack direction="row">
            <Button variant="contained" onClick={save} disabled={busy || changed.length === 0}>
              Save the flight
            </Button>
          </Stack>
        )}
      </Stack>
    </SectionCard>
  );
}

export default FlightInfoCard;
