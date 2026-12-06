import { Button, Chip, Stack, Typography } from "@mui/material";

import SectionCard from "../Common/SectionCard";
import { FLIGHT_STATUS } from "../../constants/flights";

const AFTER_BOOKING = [FLIGHT_STATUS.BOOKED, FLIGHT_STATUS.DEPARTED, FLIGHT_STATUS.LANDED];

// The emails of a flight and how many cats each has reached. The settling-in guide, "on their way" and "landed" go out by themselves
// when the status changes, and the button here sends them to anyone who missed one (for example when an email failed).
// Each count is for the cats of the flight; an adopter with two cats gets one email.
function FlightEmailsCard({ flight, cats, busy, onSendDate, onCollection, onDayEmail }) {
  const total = cats.length;
  const count = (pick) => cats.filter(pick).length;
  const open = [FLIGHT_STATUS.PLANNING, FLIGHT_STATUS.DATES_SENT, FLIGHT_STATUS.BOOKED].includes(flight.status);

  const rows = [
    {
      key: "date",
      title: "Proposed date",
      detail: "To the adopter, the Rescue Partner and the foster, with a yes or no.",
      done: count((cat) => cat.parties.some((party) => party.sentAt)),
      enabled: open && Boolean(flight.flightDate) && total > 0,
      label: "Send the date",
      run: () => onSendDate(false),
      extra: flight.status !== FLIGHT_STATUS.PLANNING && open ? { label: "Ask everyone again", run: () => onSendDate(true) } : null,
    },
    {
      key: "collection",
      title: "How will you collect?",
      detail: "The adopter chooses from the options for their country.",
      done: count((cat) => cat.collection?.sentAt || cat.collection?.choice),
      enabled: open && total > 0,
      label: "Send to those who have not chosen",
      run: onCollection,
    },
    {
      key: "guide",
      title: "Settling-in guide",
      detail: "The 3-3-3 rule. Sent by itself when the flight is booked.",
      done: count((cat) => cat.stamps.guide),
      enabled: AFTER_BOOKING.includes(flight.status),
      label: "Send to those who missed it",
      run: () => onDayEmail("guide"),
    },
    {
      key: "details",
      title: "Flight number and tracker",
      detail: "To the adopter. Needs the flight number.",
      done: count((cat) => cat.stamps.details),
      enabled: open && Boolean(flight.flightNumber) && total > 0,
      label: "Send the flight details",
      run: () => onDayEmail("details"),
    },
    {
      key: "briefing",
      title: "Foster briefing",
      detail: "To the foster, with the button to confirm the hand-over.",
      done: count((cat) => cat.stamps.briefing),
      enabled: open && Boolean(flight.flightDate) && total > 0,
      label: "Send the briefing",
      run: () => onDayEmail("briefing"),
    },
    {
      key: "departed",
      title: "On their way",
      detail: "To the adopter. Sent by itself when you mark the flight as on its way.",
      done: count((cat) => cat.stamps.departed),
      enabled: [FLIGHT_STATUS.DEPARTED, FLIGHT_STATUS.LANDED].includes(flight.status),
      label: "Send to those who missed it",
      run: () => onDayEmail("departed"),
    },
    {
      key: "landed",
      title: "Landed",
      detail: "To the adopter. Sent by itself when you mark the flight as landed.",
      done: count((cat) => cat.stamps.landed),
      enabled: flight.status === FLIGHT_STATUS.LANDED,
      label: "Send to those who missed it",
      run: () => onDayEmail("landed"),
    },
  ];

  return (
    <SectionCard title="Emails">
      <Stack spacing={2}>
        {rows.map((row) => (
          <Stack key={row.key} direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ alignItems: { sm: "center" } }}>
            <Stack sx={{ flex: 1 }}>
              <Typography sx={{ fontWeight: 600 }}>{row.title}</Typography>
              <Typography variant="body2" color="text.secondary">
                {row.detail}
              </Typography>
            </Stack>
            <Chip size="small" color={total > 0 && row.done === total ? "success" : "default"} label={`${row.done} of ${total} cats`} />
            <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
              <Button size="small" variant="outlined" disabled={busy || !row.enabled} onClick={row.run}>
                {row.label}
              </Button>
              {row.extra && (
                <Button size="small" disabled={busy} onClick={row.extra.run}>
                  {row.extra.label}
                </Button>
              )}
            </Stack>
          </Stack>
        ))}
      </Stack>
    </SectionCard>
  );
}

export default FlightEmailsCard;
