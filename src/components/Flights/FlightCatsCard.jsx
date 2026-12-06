import { Link as RouterLink } from "react-router-dom";
import { Alert, Box, Button, Chip, Stack, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography } from "@mui/material";

import SectionCard from "../Common/SectionCard";
import { COLLECTION_REGION_LABEL } from "../../constants/flights";

const PROPOSAL = {
  not_sent: { label: "Date not sent", color: "default" },
  asked: { label: "Waiting for answers", color: "warning" },
  confirmed: { label: "Date confirmed", color: "success" },
  declined: { label: "Said no", color: "error" },
};

// One person's answer to the date as a small chip: yes, no, waiting, or no email to ask.
function PartyChip({ party }) {
  let label = "Not asked";
  let color = "default";

  if (!party.hasEmail) label = "No email";
  else if (party.answer === "yes") [label, color] = ["Yes", "success"];
  else if (party.answer === "no") [label, color] = ["No", "error"];
  else if (party.sentAt) [label, color] = ["Waiting", "warning"];

  return <Chip size="small" color={color} label={`${party.label}: ${label}`} variant={color === "default" ? "outlined" : "filled"} />;
}

// The cats of a flight, with where each one stands: the date, the collection, the countdown and the gaps in what an agent needs.
function FlightCatsCard({ cats, editable, onAdd, onRemove, onOpen }) {
  return (
    <SectionCard title={`Cats on this flight (${cats.length})`}>
      <Stack spacing={2}>
        {editable && (
          <Stack direction="row">
            <Button variant="outlined" onClick={onAdd}>
              Add cats
            </Button>
          </Stack>
        )}

        {cats.length === 0 ? (
          <Alert severity="info">No cats yet. Add the cats of approved adoptions. Consolidated cargo usually has 5 or 6.</Alert>
        ) : (
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Cat</TableCell>
                  <TableCell>The date</TableCell>
                  <TableCell>Collection</TableCell>
                  <TableCell>Countdown</TableCell>
                  <TableCell>Missing for the agent</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {cats.map((cat) => (
                  <TableRow key={cat.catId} hover>
                    <TableCell>
                      <Typography sx={{ fontWeight: 600 }}>{cat.catName}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        <RouterLink to={`/active-applications/${cat.applicationId}`}>{cat.adopterName}</RouterLink>
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Stack spacing={0.5} sx={{ alignItems: "flex-start" }}>
                        <Chip size="small" color={PROPOSAL[cat.proposal].color} label={PROPOSAL[cat.proposal].label} />
                        {cat.parties.map((party) => (
                          <PartyChip key={party.party} party={party} />
                        ))}
                      </Stack>
                    </TableCell>
                    <TableCell>
                      {cat.collection?.choice ? (
                        <Tooltip title={cat.collection.note || ""}>
                          <span>
                            {COLLECTION_REGION_LABEL[cat.collection.region]}: {cat.collection.label}
                          </span>
                        </Tooltip>
                      ) : cat.collection?.sentAt ? (
                        "Asked, no answer"
                      ) : (
                        "Not asked"
                      )}
                    </TableCell>
                    <TableCell>
                      {cat.ready ? <Chip size="small" color="success" label="Ready" /> : <Chip size="small" color="warning" label={`${cat.missingCountdown.length} to do`} />}
                      {!cat.ready && (
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                          {cat.missingCountdown.join(", ")}
                        </Typography>
                      )}
                      {cat.dropoffAt && <Chip size="small" color="info" label="Handed over" sx={{ mt: 0.5 }} />}
                    </TableCell>
                    <TableCell sx={{ maxWidth: 220 }}>
                      {cat.gaps.length === 0 ? (
                        <Typography variant="body2" color="text.secondary">
                          Nothing
                        </Typography>
                      ) : (
                        <Typography variant="body2">{cat.gaps.join(", ")}</Typography>
                      )}
                    </TableCell>
                    <TableCell align="right">
                      <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
                        <Button size="small" onClick={() => onOpen(cat)}>
                          Details
                        </Button>
                        {editable && (
                          <Button size="small" color="error" onClick={() => onRemove(cat)}>
                            Remove
                          </Button>
                        )}
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
      </Stack>
    </SectionCard>
  );
}

export default FlightCatsCard;
