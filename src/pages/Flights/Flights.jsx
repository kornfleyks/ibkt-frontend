import { useEffect, useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import { Alert, Box, Button, Card, CardActionArea, CardContent, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from "@mui/material";

import PageHeader from "../../components/PageHeader";
import SectionCard from "../../components/Common/SectionCard";
import StatusTag from "../../components/Common/StatusTag";
import useDateFormat from "../../hooks/useDateFormat";
import { FLIGHT_KIND_LABEL } from "../../constants/flights";
import { createFlight, getFlights } from "../../services/FlightsService";

const TONE = { planning: "butter", dates_sent: "lavender", booked: "sage", departed: "sage", landed: "gold", cancelled: "peach" };

function NewFlightDialog({ open, onClose, onCreated }) {
  const [values, setValues] = useState({ kind: "consolidated", name: "", flightDate: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function create() {
    setBusy(true);
    setError(null);

    try {
      const result = await createFlight({ ...values, flightDate: values.flightDate || null });

      onCreated(result.flight);
    } catch (err) {
      setError(err.message || "The flight could not be made.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="xs">
      <DialogTitle>New flight</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField select label="Kind" value={values.kind} onChange={(event) => setValues({ ...values, kind: event.target.value })}>
            <MenuItem value="consolidated">Consolidated cargo: Mia sets the date</MenuItem>
            <MenuItem value="ad_hoc">Ad hoc: the agent sets the date</MenuItem>
          </TextField>
          <TextField label="Name, for example January cargo" value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} slotProps={{ htmlInput: { maxLength: 120 } }} />
          <TextField label="Flight date (you can set it later)" type="date" value={values.flightDate} onChange={(event) => setValues({ ...values, flightDate: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button variant="contained" onClick={create} disabled={busy || !values.name.trim()}>
          Make the flight
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// Flights (client brief, 30 Nov 2026, section 5): the planned and past flights, and the cats waiting for a later one after
// somebody said no to the date.
function Flights() {
  const navigate = useNavigate();
  const { formatDateString } = useDateFormat();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [newOpen, setNewOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    getFlights()
      .then((result) => !cancelled && setData(result))
      .catch((err) => !cancelled && setError(err.message || "The flights could not be loaded."));

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Stack spacing={3}>
      <PageHeader
        title="Flights"
        subtitle="Plan a flight for the cats, ask everyone to confirm the date, and follow it to landing"
        actions={
          <Button variant="contained" onClick={() => setNewOpen(true)}>
            New flight
          </Button>
        }
      />

      {error && <Alert severity="error">{error}</Alert>}

      {!data && !error && (
        <Stack sx={{ alignItems: "center", py: 6 }}>
          <CircularProgress />
        </Stack>
      )}

      {data && data.waiting.length > 0 && (
        <SectionCard title={`Waiting for a later flight (${data.waiting.length})`}>
          <Stack spacing={1.5}>
            {data.waiting.map((cat) => (
              <Box key={cat.catId}>
                <Typography sx={{ fontWeight: 600 }}>
                  {cat.catName}{" "}
                  <Typography component="span" color="text.secondary">
                    (<RouterLink to={`/active-applications/${cat.applicationId}`}>{cat.adopterName}</RouterLink>)
                  </Typography>
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {cat.reason}
                </Typography>
              </Box>
            ))}
            <Typography variant="body2" color="text.secondary">
              Open a flight and use Add cats to put them on it.
            </Typography>
          </Stack>
        </SectionCard>
      )}

      {data && data.flights.length === 0 && <Alert severity="info">No flights yet. Use New flight to plan the first one.</Alert>}

      {data?.flights.map((flight) => (
        <Card key={flight.id}>
          <CardActionArea component={RouterLink} to={`/flights/${flight.id}`}>
            <CardContent>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: { sm: "center" }, justifyContent: "space-between" }}>
                <Box>
                  <Typography variant="h6">{flight.name}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {FLIGHT_KIND_LABEL[flight.kind]}
                    {flight.flightDate ? `, ${formatDateString(flight.flightDate)}` : ", no date yet"}
                    {flight.flightNumber ? `, ${flight.flightNumber}` : ""}
                  </Typography>
                </Box>
                <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
                  <Typography variant="body2">
                    {flight.cats} cat{flight.cats === 1 ? "" : "s"}, {flight.confirmed} confirmed
                  </Typography>
                  <StatusTag label={flight.statusLabel} tone={TONE[flight.status]} />
                </Stack>
              </Stack>
            </CardContent>
          </CardActionArea>
        </Card>
      ))}

      <NewFlightDialog open={newOpen} onClose={() => setNewOpen(false)} onCreated={(flight) => navigate(`/flights/${flight.id}`)} />
    </Stack>
  );
}

export default Flights;
