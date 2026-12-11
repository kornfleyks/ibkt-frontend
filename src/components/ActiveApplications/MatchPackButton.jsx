import { useEffect, useState } from "react";
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Grid, Stack, Typography } from "@mui/material";

import { getMatchView } from "../../services/ApplicantFlowService";

function Lines({ lines }) {
  if (!lines?.length) return <Typography variant="body2" color="text.secondary">Nothing recorded yet.</Typography>;

  return (
    <Stack spacing={1}>
      {lines.map((line) => (
        <Box key={line.label}>
          <Typography variant="caption" color="text.secondary">
            {line.label}
          </Typography>
          <Typography variant="body2" sx={{ whiteSpace: "pre-line" }}>
            {line.value}
          </Typography>
        </Box>
      ))}
    </Stack>
  );
}

function Column({ title, children }) {
  return (
    <Grid size={{ xs: 12, md: 4 }}>
      <Typography variant="overline" color="text.secondary">
        {title}
      </Typography>
      <Stack spacing={1.5} sx={{ mt: 0.5 }}>
        {children}
      </Stack>
    </Grid>
  );
}

const orNone = (value, none = "Not recorded yet") => (String(value ?? "").trim() ? value : none);

// What the references review found, the Reference Outcome a person set, and the flags for Mia from the forms.
function referenceLines(pack) {
  return [
    { label: "References review (summary and mismatches)", value: orNone(pack.references.notes, "No references review accepted yet.") },
    ...(pack.references.outcome ? [{ label: "Reference Outcome", value: pack.references.outcome }] : []),
    ...pack.flags.map((flag) => ({ label: `Flag: ${flag.title}`, value: flag.detail })),
  ];
}

// The pack for whoever takes Call 2, as plain text to copy.
function packText(view) {
  const { pack, adopter, cats, notes } = view;

  return [
    `Call 2 pack: ${adopter.name}${cats.length ? ` and ${cats.map((cat) => cat.name).join(" and ")}` : ""}`,
    "",
    ...cats.flatMap((cat) => [`The cat: ${cat.name}`, ...(cat.advert ? [cat.advert.tagline, cat.advert.frontWindow] : cat.profile.map((line) => `${line.label}: ${line.value}`)), ""]),
    `Adoption fee: ${orNone(pack.fee, "Not set yet, confirm it for this cat")}`,
    `Nearest airports: ${orNone(pack.airports, "Not given yet")}`,
    pack.travel ? `Travel: ${[pack.travel.status, pack.travel.travelDate, [pack.travel.departureAirport, pack.travel.arrivalAirport].filter(Boolean).join(" to ")].filter(Boolean).join(", ")}` : "Travel: not planned yet",
    "",
    "Open points from Call 1",
    `Call 1 summary: ${orNone(notes.call1.summary, "none")}`,
    `Still unanswered: ${orNone(pack.openPoints.missingInformation, "none")}`,
    `Questions to ask: ${orNone(pack.openPoints.suggestedQuestions, "none")}`,
    "",
    "Reference flags: what to ask on Call 2",
    ...referenceLines(pack).map((line) => `${line.label}: ${line.value}`),
  ].join("\n");
}

// "Match and Call 2 pack": the adopter, the matched cat and the call notes side by side (client brief, 30 Nov 2026), and
// below them the pack for whoever takes Call 2: the cat's profile, the fee, travel for their airport and the open points
// from Call 1. Read only, composed from what is on the records. Only for an application with a cat matched.
function MatchPackButton({ applicationId }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return undefined;

    let cancelled = false;

    getMatchView(applicationId)
      .then((data) => !cancelled && setView(data))
      .catch((err) => !cancelled && setError(err.message));

    return () => {
      cancelled = true;
    };
  }, [open, applicationId]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(packText(view));
      setCopied(true);
    } catch {
      setError("The pack could not be copied. Select the text and copy it instead.");
    }
  }

  return (
    <>
      <Button variant="outlined" onClick={() => setOpen(true)}>
        Match and Call 2 pack
      </Button>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="lg" fullWidth>
        <DialogTitle>Match and Call 2 pack</DialogTitle>

        <DialogContent dividers>
          {error && <Alert severity="error">{error}</Alert>}

          {!view && !error && (
            <Stack sx={{ alignItems: "center", py: 3 }}>
              <CircularProgress size={26} />
            </Stack>
          )}

          {view && (
            <Stack spacing={3}>
              <Grid container spacing={3}>
                <Column title="The adopter">
                  <Typography variant="h6">{view.adopter.name}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {[view.adopter.city, view.adopter.country].filter(Boolean).join(", ")}
                  </Typography>
                  <Lines lines={view.adopter.lines} />
                </Column>

                <Column title="The cat">
                  {view.cats.length === 0 && <Typography variant="body2" color="text.secondary">No cat is matched yet.</Typography>}
                  {view.cats.map((cat) => (
                    <Stack key={cat.id} spacing={1}>
                      <Typography variant="h6">{cat.name}</Typography>
                      {cat.advert && (
                        <Typography variant="body2" sx={{ fontStyle: "italic" }}>
                          {cat.advert.tagline}
                        </Typography>
                      )}
                      <Lines lines={cat.profile} />
                    </Stack>
                  ))}
                </Column>

                <Column title="The call notes">
                  <Lines
                    lines={[
                      { label: "Call 1 summary", value: view.notes.call1.summary },
                      { label: "Call 2 summary", value: view.notes.call2.summary },
                    ].filter((line) => String(line.value ?? "").trim())}
                  />
                </Column>
              </Grid>

              <Divider />

              <Box>
                <Typography variant="h6" sx={{ mb: 1.5 }}>
                  Call 2 pack
                </Typography>
                <Grid container spacing={3}>
                  <Column title="Fee and travel">
                    <Lines
                      lines={[
                        { label: "Adoption fee", value: orNone(view.pack.fee, "Not set yet. Confirm the fee for this cat before the call.") },
                        { label: "Nearest airports", value: orNone(view.pack.airports, "Not given yet. It comes with the second form.") },
                        {
                          label: "Travel",
                          value: view.pack.travel
                            ? [view.pack.travel.status, view.pack.travel.travelDate, [view.pack.travel.departureAirport, view.pack.travel.arrivalAirport].filter(Boolean).join(" to "), view.pack.travel.notes].filter(Boolean).join(", ")
                            : "Not planned yet.",
                        },
                      ]}
                    />
                  </Column>

                  <Column title="Open points from Call 1">
                    <Lines
                      lines={[
                        { label: "Still unanswered", value: view.pack.openPoints.missingInformation },
                        { label: "Questions to ask", value: view.pack.openPoints.suggestedQuestions },
                      ].filter((line) => String(line.value ?? "").trim())}
                    />
                  </Column>

                  <Column title="Reference flags: what to ask on Call 2">
                    <Lines lines={referenceLines(view.pack)} />
                  </Column>
                </Grid>
              </Box>
            </Stack>
          )}
        </DialogContent>

        <DialogActions>
          {copied && (
            <Typography variant="body2" color="success.main" sx={{ mr: "auto" }}>
              Copied.
            </Typography>
          )}
          <Button onClick={copy} disabled={!view}>
            Copy the pack as text
          </Button>
          <Button onClick={() => setOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

export default MatchPackButton;
