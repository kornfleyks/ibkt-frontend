import { useEffect, useState } from "react";
import { Alert, Box, Button, Chip, CircularProgress, Divider, Stack, TextField, Typography } from "@mui/material";

import SectionCard from "../../../Common/SectionCard";
import ListEditor from "../../../GoingHome/ListEditor";
import useDateFormat from "../../../../hooks/useDateFormat";
import { LIST_STATUS } from "../../../../constants/goingHome";
import { getApplicationGoingHome, remindRescuer, saveStaffGoingHomeList, sendGoingHomeListToAdopter } from "../../../../services/GoingHomeService";

const asDate = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T00:00:00`) : null);

function CatGoingHome({ applicationId, cat, onChanged }) {
  const { formatDate, formatDateTime } = useDateFormat();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const { list } = cat;
  const sent = list.status === LIST_STATUS.SENT;
  const ready = list.status === LIST_STATUS.RESCUER_CONFIRMED;

  async function act(work, done) {
    setBusy(true);
    setNotice(null);

    try {
      onChanged(await work());
      setNotice({ severity: "success", text: done });
    } catch (err) {
      setNotice({ severity: "error", text: err.message || "Something went wrong." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack spacing={2}>
      <Typography variant="h6" component="h3">
        {cat.catName}
      </Typography>

      <Typography variant="body2" color="text.secondary">
        {cat.flight.date ? `Flight on ${formatDate(asDate(cat.flight.date))}. The Rescue Partner's checklist is due ${formatDate(asDate(cat.dueDate))}.` : "No flight date yet, so the Rescue Partner's checklist has no deadline."}
      </Typography>

      <Stack spacing={1}>
        <Typography variant="subtitle2">Rescue Partner's checklist ({cat.items.filter((item) => item.done).length} of {cat.items.length} done)</Typography>
        {cat.items.map((item) => (
          <Stack key={item.key} direction="row" spacing={1} sx={{ alignItems: "baseline" }}>
            <Chip size="small" label={item.done ? "Done" : "To do"} color={item.done ? "success" : "warning"} sx={{ minWidth: 60 }} />
            <Typography variant="body2">
              {item.label}
              {!item.done && item.detail ? `: ${item.detail}` : ""}
            </Typography>
          </Stack>
        ))}

        <Typography variant="caption" color="text.secondary">
          {cat.reminders.sent} reminder{cat.reminders.sent === 1 ? "" : "s"} sent{cat.reminders.lastAt ? `, the last on ${formatDateTime(new Date(cat.reminders.lastAt))}` : ""}.
          {cat.reminders.flaggedAt ? ` Mia was told on ${formatDate(new Date(cat.reminders.flaggedAt))} that it was late.` : ""}
        </Typography>

        {cat.missing > 0 && (
          <Stack direction="row">
            <Button size="small" variant="outlined" disabled={busy} onClick={() => act(() => remindRescuer(applicationId, cat.catId), "The Rescue Partner was reminded.")}>
              Remind the Rescue Partner now
            </Button>
          </Stack>
        )}
      </Stack>

      <Divider />

      <Stack spacing={1.5}>
        <Typography variant="subtitle2">Going-home list</Typography>
        <Alert severity={sent ? "success" : ready ? "info" : "warning"}>
          {list.statusLabel}
          {sent && list.sentAt ? ` on ${formatDateTime(new Date(list.sentAt))}` : ""}
        </Alert>

        <ListEditor key={`${list.status}-${list.rescuerConfirmedAt ?? ""}`} answers={list.answers} disabled={sent} onSave={async (answers) => onChanged(await saveStaffGoingHomeList(applicationId, cat.catId, answers))} />

        {ready && (
          <Box>
            <TextField
              label="A personal note for the adopter (optional)"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              multiline
              minRows={2}
              fullWidth
              slotProps={{ htmlInput: { maxLength: 3000 } }}
              sx={{ mb: 1.5 }}
            />
            <Button variant="contained" disabled={busy} onClick={() => act(() => sendGoingHomeListToAdopter(applicationId, cat.catId, message), "The list was sent to the adopter.")}>
              Check done: send the list to the adopter
            </Button>
          </Box>
        )}

        {!ready && !sent && (
          <Typography variant="caption" color="text.secondary">
            You can send the list to the adopter once the Rescue Partner has confirmed it. You can edit it before then.
          </Typography>
        )}

        {notice && <Alert severity={notice.severity}>{notice.text}</Alert>}
      </Stack>
    </Stack>
  );
}

// The going-home side of the adoption on the Travel tab (client brief, 30 Nov 2026, section 4): each cat's rescuer checklist
// with its reminders, and the going-home list that IBKT checks and sends to the adopter. Nothing shows before the adoption is
// approved.
function GoingHomeCard({ application }) {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    getApplicationGoingHome(application.id)
      .then((data) => !cancelled && setState(data))
      .catch((err) => !cancelled && setError(err.message || "The going-home details could not be loaded."));

    return () => {
      cancelled = true;
    };
  }, [application.id]);

  if (error) return <Alert severity="error">{error}</Alert>;

  if (!state) {
    return (
      <Stack sx={{ alignItems: "center", py: 2 }}>
        <CircularProgress size={22} />
      </Stack>
    );
  }

  if (!state.approved) return null;

  return (
    <SectionCard title="Going home">
      <Stack spacing={4}>
        {state.cats.map((cat) => (
          <CatGoingHome key={cat.catId} applicationId={application.id} cat={cat} onChanged={(next) => setState(next)} />
        ))}
      </Stack>
    </SectionCard>
  );
}

export default GoingHomeCard;
