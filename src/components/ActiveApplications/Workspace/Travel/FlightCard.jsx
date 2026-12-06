import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Alert, Box, Button, Chip, CircularProgress, Stack, Typography } from "@mui/material";

import SectionCard from "../../../Common/SectionCard";
import useAuth from "../../../../hooks/useAuth";
import useDateFormat from "../../../../hooks/useDateFormat";
import { isAdminRole } from "../../../../constants/roles";
import { COLLECTION_REGION_LABEL, FLIGHT_STATUS_LABEL, PARTY_LABEL } from "../../../../constants/flights";
import { getApplicationFlight } from "../../../../services/FlightsService";

const PROPOSAL = { not_sent: "Date not sent yet", asked: "Waiting for answers to the date", confirmed: "Date confirmed", declined: "Someone said no" };

// The flight of an application (client brief, 30 Nov 2026, section 5), read-only here: which flight, where each person stands on the
// date, how the adopter collects and what is missing. Flights are planned on the Flights page, by Mia.
function FlightCard({ application }) {
  const { user } = useAuth();
  const { formatDateString } = useDateFormat();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    getApplicationFlight(application.id)
      .then((result) => !cancelled && setData(result))
      .catch((err) => !cancelled && setError(err.message || "The flight could not be loaded."));

    return () => {
      cancelled = true;
    };
  }, [application.id]);

  if (error) return <Alert severity="info">{error}</Alert>;

  if (!data) {
    return (
      <Stack sx={{ alignItems: "center", py: 2 }}>
        <CircularProgress size={22} />
      </Stack>
    );
  }

  return (
    <SectionCard title="Flight">
      {!data.flight ? (
        <Alert severity="info">{data.waiting ? `Waiting for a later flight. ${data.waiting}` : "This adoption is not on a flight yet. Flights are planned on the Flights page."}</Alert>
      ) : (
        <Stack spacing={2}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1 }}>
            <Typography sx={{ fontWeight: 600 }}>
              {data.flight.name}
              {data.flight.flightDate ? `, ${formatDateString(data.flight.flightDate)}` : ""}
            </Typography>
            <Chip size="small" label={FLIGHT_STATUS_LABEL[data.flight.status]} />
            {isAdminRole(user?.role) && (
              <Button size="small" component={RouterLink} to={`/flights/${data.flight.id}`}>
                Open the flight
              </Button>
            )}
          </Stack>

          {data.cats.map((cat) => (
            <Box key={cat.catId}>
              <Typography sx={{ fontWeight: 600 }}>{cat.catName}</Typography>
              <Stack direction="row" spacing={1} sx={{ mt: 0.5, flexWrap: "wrap", rowGap: 1 }}>
                <Chip size="small" color={cat.proposal === "confirmed" ? "success" : cat.proposal === "declined" ? "error" : "default"} label={PROPOSAL[cat.proposal]} />
                {cat.parties.map((party) => (
                  <Chip key={party.party} size="small" variant="outlined" label={`${PARTY_LABEL[party.party]}: ${!party.hasEmail ? "no email" : party.answer ?? (party.sentAt ? "waiting" : "not asked")}`} />
                ))}
                <Chip size="small" color={cat.ready ? "success" : "warning"} label={cat.ready ? "Countdown done" : `Countdown: ${cat.missingCountdown.join(", ")}`} />
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                Collection: {cat.collection?.choice ? `${COLLECTION_REGION_LABEL[cat.collection.region]}, ${cat.collection.label}` : cat.collection?.sentAt ? "asked, no answer yet" : "not asked yet"}
                {cat.gaps.length > 0 ? `. Missing for the agent: ${cat.gaps.join(", ")}.` : ""}
              </Typography>
            </Box>
          ))}
        </Stack>
      )}
    </SectionCard>
  );
}

export default FlightCard;
