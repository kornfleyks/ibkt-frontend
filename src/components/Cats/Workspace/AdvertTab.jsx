import { useEffect, useState } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import SectionCard from "../../Common/SectionCard";
import AdvertPreview from "./AdvertPreview";
import useDateFormat from "../../../hooks/useDateFormat";
import { approveAdvert, askQueenieToChange, checkAdvertAgain, getAdvert, restoreAdvertVersion, saveAdvertEdit, writeAdvertAgain } from "../../../services/AdvertService";

// The advert of the cat, in Mia's format (docs/cat-adverts.md): a tagline, front window copy of 60 to 80
// words, the full profile and internal notes that are never published. It is written once the cat passes the
// listing check. Only Mia approves, and approving makes a version the live advert without locking anything:
// she can change it later, the live version stays live until she approves a newer one, and every version is
// kept. Staff can change a draft before the first approval.
const wordCount = (text) => String(text ?? "").trim().split(/\s+/).filter(Boolean).length;

const REASONS = { ready: "Written by Queenie", retry: "Written by Queenie", change: "Changed by Queenie", update: "Rewritten for an update", edit: "Edited by hand", restore: "Earlier version brought back", approve: "Approved" };

function AdvertText({ advert, facts, availability, showNotes }) {
  const words = wordCount(advert.frontWindow);

  return (
    <Stack spacing={1.5} sx={{ maxWidth: 760 }}>
      {advert.tagline && (
        <Typography variant="h6" component="h3">
          {advert.tagline}
        </Typography>
      )}

      {facts && (
        <Typography variant="body2" color="text.secondary">
          {availability}. {facts}
        </Typography>
      )}

      {advert.frontWindow && (
        <>
          <Typography variant="overline" color="text.secondary">
            Front window copy ({words} words)
          </Typography>
          <Typography sx={{ whiteSpace: "pre-wrap" }}>{advert.frontWindow}</Typography>
        </>
      )}

      <Typography variant="overline" color="text.secondary">
        Full profile
      </Typography>
      <Typography sx={{ whiteSpace: "pre-wrap" }}>{advert.body}</Typography>

      {showNotes && advert.internalNotes && (
        <Alert severity="info" icon={false}>
          <Typography variant="subtitle2">Internal notes (not published)</Typography>
          <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
            {advert.internalNotes}
          </Typography>
        </Alert>
      )}
    </Stack>
  );
}

function ChecksPanel({ checks, onCheckAgain, working }) {
  if (!checks) return null;

  const blocks = checks.mechanical.filter((issue) => issue.severity === "block");
  const warns = checks.mechanical.filter((issue) => issue.severity === "warn");
  const facts = checks.factCheck ?? [];
  const voice = checks.voiceCheck ?? [];
  const clean = !checks.error && blocks.length + warns.length + facts.length + voice.length === 0;

  return (
    <Stack spacing={1} sx={{ maxWidth: 760 }}>
      <Typography variant="subtitle2">Checks before approving</Typography>

      {checks.error && <Alert severity="warning">{checks.error}</Alert>}
      {clean && <Alert severity="success">Nothing was found. The facts match the cat's record and the voice follows IBKT's rules.</Alert>}

      {blocks.map((issue) => (
        <Alert key={issue.rule} severity="error">
          {issue.message}
        </Alert>
      ))}

      {warns.map((issue) => (
        <Alert key={issue.rule} severity="warning">
          {issue.message}
        </Alert>
      ))}

      {facts.length > 0 && (
        <Alert severity="warning" icon={false}>
          <Typography variant="subtitle2">Not backed by the cat's record</Typography>
          {facts.map((item, index) => (
            <Typography key={`${item.quote}-${index}`} variant="body2" sx={{ mt: 0.5 }}>
              "{item.quote}": {item.why}
            </Typography>
          ))}
        </Alert>
      )}

      {voice.length > 0 && (
        <Alert severity="warning" icon={false}>
          <Typography variant="subtitle2">IBKT voice</Typography>
          {voice.map((item, index) => (
            <Typography key={`${item.quote}-${index}`} variant="body2" sx={{ mt: 0.5 }}>
              "{item.quote}": {item.why}
            </Typography>
          ))}
        </Alert>
      )}

      <Stack direction="row">
        <Button size="small" onClick={onCheckAgain} disabled={working}>
          Check again
        </Button>
      </Stack>
    </Stack>
  );
}

function AdvertTab({ cat }) {
  const { formatDateTime } = useDateFormat();
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);
  const [change, setChange] = useState("");
  const [approving, setApproving] = useState(false);
  const [readChecks, setReadChecks] = useState(false);
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    let cancelled = false;

    getAdvert(cat.id)
      .then((data) => !cancelled && setState(data))
      .catch((err) => {
        console.error("Failed to load the advert:", err);

        if (!cancelled) setError(err?.message || "Failed to load the advert.");
      })
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [cat.id]);

  // Runs one action and shows the state it answers, or its error (and the current state again).
  async function run(label, action) {
    setWorking(label);
    setError(null);

    try {
      setState(await action());

      return true;
    } catch (err) {
      console.error(`Advert: ${label} failed:`, err);
      setError(err?.message || "Something went wrong.");
      getAdvert(cat.id).then(setState).catch(() => {});

      return false;
    } finally {
      setWorking(null);
    }
  }

  if (loading) {
    return (
      <Stack sx={{ alignItems: "center", py: 4 }}>
        <CircularProgress size={28} sx={{ color: "text.secondary" }} />
      </Stack>
    );
  }

  if (!state) return <Alert severity="error">{error}</Alert>;

  const { live, working: draft } = state;
  const busy = working !== null;
  const failed = draft?.status === "failed";
  const hasDraft = draft?.status === "draft";
  const waitingForCheck = !live && !draft && state.missing.length > 0;

  function startEditing() {
    const source = hasDraft ? draft : live;

    setEditing({ tagline: source?.tagline ?? "", frontWindow: source?.frontWindow ?? "", body: source?.body ?? "", internalNotes: source?.internalNotes ?? "" });
  }

  async function handleSaveEdit() {
    if (await run("Saving", () => saveAdvertEdit(cat.id, editing))) setEditing(null);
  }

  async function handleChange() {
    if (await run("Queenie is rewriting", () => askQueenieToChange(cat.id, change))) setChange("");
  }

  async function handleApprove() {
    if (await run("Approving", () => approveAdvert(cat.id, draft.id, readChecks))) {
      setApproving(false);
      setReadChecks(false);
    } else {
      setApproving(false);
    }
  }

  const checks = draft?.checks;
  const foundSomething = checks && (checks.factCheck?.length ?? 0) + (checks.voiceCheck?.length ?? 0) > 0;

  return (
    <Stack spacing={2}>
      {!state.enabled && <Alert severity="info">Adverts are not switched on on this server, so Queenie writes nothing new. The checks of the rules run, but the review of the facts does not.</Alert>}
      {error && <Alert severity="error">{error}</Alert>}

      {state.group && (
        <Alert severity="info">
          This is one joint advert for {state.group.map((member) => member.name).join(" and ")}, who are adopted together. The same advert shows on each cat's tab, and a change made here is a change for all of them. It is written once every cat of the group passes the listing check.
        </Alert>
      )}

      {waitingForCheck && (
        <Alert severity="info">
          The advert is written once {state.group ? "every cat of the group passes" : `${cat.name} passes`} the listing check, so it is written from complete details. Still needed: {state.missing.join(", ")}.
        </Alert>
      )}

      {live && (
        <SectionCard title="Live advert">
          <Stack spacing={2}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
              <Chip size="small" color="success" label={`Approved by ${live.createdBy?.name ?? "Mia"} ${formatDateTime(new Date(live.createdAt))}`} />
              {state.needsReview && <Chip size="small" color="warning" label={state.needsReviewReason ? "Needs review: news was accepted that changes the advert" : state.group ? "Needs review: the details of the cats changed since" : "Needs review: the cat's details changed since"} />}
            </Stack>

            <AdvertText advert={live} facts={state.factsLine} availability={state.availability} showNotes />

            <Stack direction="row" spacing={1}>
              <Button size="small" variant="outlined" onClick={() => setPreview(live)}>
                Preview
              </Button>
            </Stack>
          </Stack>
        </SectionCard>
      )}

      {(draft || (!live && !waitingForCheck)) && (
        <SectionCard title={live ? "Newer version, not live yet" : "Draft advert"}>
          <Stack spacing={2}>
            {!draft && <Typography color="text.secondary">No advert has been written for this cat yet.</Typography>}
            {failed && <Alert severity="warning">The last attempt failed: {draft.error}</Alert>}

            {editing && (
              <Stack spacing={1.5} sx={{ maxWidth: 760 }}>
                <TextField label="Tagline" size="small" value={editing.tagline} onChange={(event) => setEditing({ ...editing, tagline: event.target.value })} disabled={busy} slotProps={{ htmlInput: { maxLength: 200 } }} />
                <TextField
                  label={`Front window copy (${wordCount(editing.frontWindow)} words, 60 to 80)`}
                  multiline
                  minRows={4}
                  value={editing.frontWindow}
                  onChange={(event) => setEditing({ ...editing, frontWindow: event.target.value })}
                  disabled={busy}
                />
                <TextField label="Full profile" multiline minRows={12} value={editing.body} onChange={(event) => setEditing({ ...editing, body: event.target.value })} disabled={busy} />
                <TextField label="Internal notes (not published)" multiline minRows={3} value={editing.internalNotes} onChange={(event) => setEditing({ ...editing, internalNotes: event.target.value })} disabled={busy} />
                <Stack direction="row" spacing={1}>
                  <Button variant="contained" size="small" onClick={handleSaveEdit} disabled={busy || !editing.tagline.trim() || !editing.frontWindow.trim() || !editing.body.trim()}>
                    {working === "Saving" ? "Saving and checking..." : "Save"}
                  </Button>
                  <Button size="small" onClick={() => setEditing(null)} disabled={busy}>
                    Cancel
                  </Button>
                </Stack>
              </Stack>
            )}

            {!editing && hasDraft && (
              <>
                <AdvertText advert={draft} facts={state.factsLine} availability={state.availability} showNotes />

                <Typography variant="body2" color="text.secondary">
                  {REASONS[draft.reason] ?? "Written"}
                  {draft.createdBy ? ` by ${draft.createdBy.name}` : ""} {formatDateTime(new Date(draft.createdAt))}.
                  {draft.instruction ? ` Asked for: ${draft.instruction}` : ""} It is a draft: it is not live.
                </Typography>

                <ChecksPanel checks={checks} working={busy} onCheckAgain={() => run("Checking", () => checkAdvertAgain(cat.id))} />
              </>
            )}

            {!editing && state.canChange && (
              <Stack spacing={1.5} sx={{ maxWidth: 760 }}>
                {(hasDraft || live) && (
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                    <TextField
                      size="small"
                      fullWidth
                      label="Ask Queenie to change…"
                      placeholder='For example "make it shorter" or "mention she is nervous with dogs at first"'
                      value={change}
                      onChange={(event) => setChange(event.target.value)}
                      disabled={busy}
                      slotProps={{ htmlInput: { maxLength: 1000 } }}
                    />
                    <Button variant="outlined" onClick={handleChange} disabled={busy || !change.trim() || !state.enabled} sx={{ whiteSpace: "nowrap" }}>
                      {working === "Queenie is rewriting" ? "Queenie is writing..." : "Ask Queenie"}
                    </Button>
                  </Stack>
                )}

                <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }} useFlexGap>
                  {(hasDraft || live) && (
                    <Button variant="outlined" size="small" onClick={startEditing} disabled={busy}>
                      Edit by hand
                    </Button>
                  )}
                  {hasDraft && (
                    <Button variant="outlined" size="small" onClick={() => setPreview(draft)} disabled={busy}>
                      Preview
                    </Button>
                  )}
                  {!hasDraft && !live && state.missing.length === 0 && (
                    <Button variant="outlined" size="small" onClick={() => run("Queenie is writing", () => writeAdvertAgain(cat.id))} disabled={busy || !state.enabled}>
                      {working ? "Writing..." : "Write the advert"}
                    </Button>
                  )}
                  {state.canApprove && hasDraft && (
                    <Button variant="contained" size="small" onClick={() => setApproving(true)} disabled={busy || state.blockers.length > 0}>
                      Approve
                    </Button>
                  )}
                </Stack>

                {state.canApprove && hasDraft && state.blockers.length > 0 && (
                  <Alert severity="warning" icon={false}>
                    <Typography variant="subtitle2">Why you cannot approve yet</Typography>
                    {state.blockers.map((reason) => (
                      <Typography key={reason} variant="body2">
                        {reason}
                      </Typography>
                    ))}
                  </Alert>
                )}

                {!state.canApprove && hasDraft && <Typography variant="body2" color="text.secondary">Only Mia approves an advert.</Typography>}
              </Stack>
            )}

            {!state.canChange && <Alert severity="info">Only Mia can change an advert that is approved.</Alert>}
          </Stack>
        </SectionCard>
      )}

      {state.versions.length > 0 && (
        <Accordion disableGutters variant="outlined">
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography variant="subtitle2">Every version ({state.versions.length})</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Stack spacing={1.5}>
              {state.versions.map((version) => (
                <Stack key={version.id} direction="row" spacing={1.5} sx={{ alignItems: "flex-start", justifyContent: "space-between" }}>
                  <div>
                    <Typography variant="body2">
                      <strong>{version.isLive ? "Live: " : ""}{version.status === "failed" ? "Failed attempt" : REASONS[version.reason] ?? version.reason}</strong>
                      {version.createdBy ? ` by ${version.createdBy.name}` : ""}, {formatDateTime(new Date(version.createdAt))}
                    </Typography>
                    {version.instruction && (
                      <Typography variant="body2" color="text.secondary">
                        {version.instruction}
                      </Typography>
                    )}
                    <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
                      {version.preview}
                    </Typography>
                  </div>
                  {state.canChange && version.status !== "failed" && !version.isLive && (
                    <Button size="small" disabled={busy} onClick={() => run("Restoring", () => restoreAdvertVersion(cat.id, version.id))}>
                      Use this one
                    </Button>
                  )}
                </Stack>
              ))}
            </Stack>
          </AccordionDetails>
        </Accordion>
      )}

      <Dialog open={approving} onClose={() => !busy && setApproving(false)}>
        <DialogTitle>Approve this advert?</DialogTitle>
        <DialogContent>
          <Typography>This version becomes the live advert. It replaces the one that is live now. You can change it again later, and every version is kept.</Typography>

          {foundSomething && (
            <FormControlLabel
              sx={{ mt: 2, alignItems: "flex-start" }}
              control={<Checkbox checked={readChecks} onChange={(event) => setReadChecks(event.target.checked)} />}
              label="The checks found something. I have read it and I still want to approve."
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setApproving(false)} disabled={busy}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleApprove} disabled={busy || (foundSomething && !readChecks)}>
            {working === "Approving" ? "Approving..." : "Approve"}
          </Button>
        </DialogActions>
      </Dialog>

      {preview && <AdvertPreview cat={cat} group={state.group} advert={{ tagline: preview.tagline, frontWindow: preview.frontWindow, body: preview.body, factsLine: state.factsLine, availability: state.availability }} onClose={() => setPreview(null)} />}
    </Stack>
  );
}

export default AdvertTab;
