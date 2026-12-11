import { useEffect, useState } from "react";
import { Alert, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, MenuItem, Stack, TextField, Typography } from "@mui/material";

import SectionCard from "../../Common/SectionCard";
import { getAdoptionContract, openPdf, previewAdoptionContract, sendDraftContract, sendFinalContract } from "../../../services/AdoptionContractService";

const dateText = (value) => (value ? new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

// Where the fee stands, from the Payments tab. Staff are told when it is still pending after the contract is signed.
function paymentDetail({ status, date, staffNotices }, sentFinal) {
  if (status === "Paid") return date ? `Paid on ${dateText(date)}` : "Paid";
  if (!status) return sentFinal ? "Set on the Payments tab when it arrives" : "";

  return `${status}, mark it Paid on the Payments tab when it arrives${staffNotices ? `. Staff were reminded ${staffNotices} time${staffNotices === 1 ? "" : "s"}` : ""}`;
}

function Step({ title, done, detail }) {
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flexWrap: "wrap" }}>
      <Chip size="small" label={done ? "Done" : "Waiting"} color={done ? "success" : "default"} sx={{ minWidth: 70 }} />
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {title}
      </Typography>
      {detail && (
        <Typography variant="body2" color="text.secondary">
          {detail}
        </Typography>
      )}
    </Stack>
  );
}

// The adoption contract of this application (client brief, row 4.1): the draft to read, the final contract to sign, and where it
// stands. Staff choose the law and type the fee, check the PDF, and send. The adopter signs online from the emailed link.
// `onChanged(fields)` keeps the page's copy of the application and the file list in step.
function AdoptionContractCard({ application, onChanged }) {
  const [state, setState] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [law, setLaw] = useState("");
  const [fee, setFee] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [confirm, setConfirm] = useState(null);

  useEffect(() => {
    let cancelled = false;

    getAdoptionContract(application.id)
      .then((next) => {
        if (cancelled) return;

        setState(next);
        setLaw(next.draft?.law || next.suggestedLaw || "");
        setFee(next.fee || "");
      })
      .catch((err) => !cancelled && setLoadError(err.message || "The contract could not be loaded."));

    return () => {
      cancelled = true;
    };
  }, [application.id]);

  if (loadError) return <Alert severity="error">{loadError}</Alert>;

  if (!state) {
    return (
      <SectionCard title="Adoption contract">
        <CircularProgress size={22} />
      </SectionCard>
    );
  }

  const cannot = state.problems.length > 0;
  const signed = Boolean(state.signed);
  const sentFinal = Boolean(state.final);
  const kind = state.draft ? "final" : "draft";
  const ready = law && fee && !cannot && !signed;

  async function preview() {
    setBusy("preview");
    setError(null);

    try {
      openPdf(await previewAdoptionContract(application.id, { kind, law, fee }));
    } catch (err) {
      setError(err.message || "The preview could not be made.");
    } finally {
      setBusy(null);
    }
  }

  async function send() {
    const which = confirm;

    setConfirm(null);
    setBusy(which);
    setError(null);
    setNotice(null);

    try {
      const next = await (which === "draft" ? sendDraftContract : sendFinalContract)(application.id, { law, fee, message });

      setState(next);
      setMessage("");
      setNotice(next.warning || (which === "draft" ? "The draft contract was emailed to the adopter." : "The final contract was emailed to the adopter with a link to sign it."));
      onChanged({
        adoptionFee: fee,
        ...(which === "draft"
          ? { draftContractGenerated: "Yes" }
          : { finalContractSent: "Yes", paymentRequired: application.paymentRequired || "GBP", paymentStatus: application.paymentStatus || "Pending" }),
      });
    } catch (err) {
      setError(err.message || "The contract could not be sent.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <SectionCard title="Adoption contract">
      <Stack spacing={2}>
        <Typography variant="body2" color="text.secondary">
          Made from the record. The adopter first gets a draft to read, then the final contract to sign online. The cats: {state.cats.map((cat) => cat.name).join(" and ") || "none matched yet"}.
        </Typography>

        <Stack spacing={1}>
          <Step title="Draft sent" done={Boolean(state.draft)} detail={state.draft ? `${dateText(state.draft.sentAt)} to ${state.draft.sentTo} (${state.draft.lawLabel}, fee £${state.draft.fee})` : ""} />
          <Step title="Final contract sent" done={sentFinal} detail={sentFinal ? `${dateText(state.final.sentAt)}, signed by ${state.final.createdByName} for IBKT` : ""} />
          <Step title="Signed by the adopter" done={signed} detail={signed ? `${state.signed.signedName}, ${dateText(state.signed.signedAt)}` : sentFinal ? "Waiting for the adopter" : ""} />
          <Step title="Fee paid" done={state.payment.status === "Paid"} detail={paymentDetail(state.payment, sentFinal)} />
        </Stack>

        {cannot && (
          <Alert severity="info">
            {state.problems.map((problem) => (
              <div key={problem}>{problem}</div>
            ))}
          </Alert>
        )}
        {error && <Alert severity="error">{error}</Alert>}
        {notice && <Alert severity="success">{notice}</Alert>}

        {!signed && (
          <>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField select size="small" label="Law of the contract" value={law} onChange={(event) => setLaw(event.target.value)} sx={{ minWidth: 220 }} disabled={Boolean(busy)} helperText={state.suggestedLaw ? "Suggested from the address" : "Choose from the address"}>
                {state.laws.map((item) => (
                  <MenuItem key={item.key} value={item.key}>
                    {item.label}
                  </MenuItem>
                ))}
              </TextField>
              <TextField size="small" label="Adoption fee (pounds)" value={fee} onChange={(event) => setFee(event.target.value)} disabled={Boolean(busy)} helperText={state.cats.length > 1 ? "One fee for both cats" : "Typed now, kept on the application"} slotProps={{ htmlInput: { inputMode: "decimal" } }} />
            </Stack>

            <TextField size="small" label="A personal note in the email (optional)" value={message} onChange={(event) => setMessage(event.target.value)} multiline minRows={2} disabled={Boolean(busy)} />

            <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
              <Button variant="outlined" onClick={preview} disabled={!ready || Boolean(busy)}>
                {busy === "preview" ? <CircularProgress size={16} sx={{ color: "inherit" }} /> : `Preview the ${kind} contract`}
              </Button>
              <Button variant="contained" onClick={() => setConfirm("draft")} disabled={!ready || Boolean(busy)}>
                {state.draft ? "Send the draft again" : "Make and send the draft"}
              </Button>
              <Button variant="contained" color="secondary" onClick={() => setConfirm("final")} disabled={!ready || !state.draft || Boolean(busy)}>
                {sentFinal ? "Send a new final contract" : "Make and send the final contract"}
              </Button>
            </Stack>
          </>
        )}
      </Stack>

      <Dialog open={Boolean(confirm)} onClose={() => setConfirm(null)}>
        <DialogTitle>{confirm === "final" ? "Send the final contract?" : "Send the draft contract?"}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {confirm === "final"
              ? `The final contract is emailed to ${application.email} with a link to sign it online. It is signed for IBKT in your name. A final contract sent earlier stops working.`
              : `The draft contract is emailed to ${application.email} to read. It cannot be signed.`}{" "}
            The fee is £{fee} and the law is {state.laws.find((item) => item.key === law)?.label}. Check the preview first.
          </DialogContentText>
          {confirm && <DocumentsNote documents={state.documents?.[confirm]} />}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(null)}>Cancel</Button>
          <Button variant="contained" onClick={send}>
            Send
          </Button>
        </DialogActions>
      </Dialog>
    </SectionCard>
  );
}

// Which cat documents the email attaches (the vet reports with the draft, the passport pages with the final contract), and a
// warning for a cat that has none. The email itself never mentions a missing document.
function DocumentsNote({ documents }) {
  if (!documents) return null;

  const attached = documents.cats.filter((cat) => cat.count > 0);

  return (
    <Stack spacing={1} sx={{ mt: 2 }}>
      {attached.length > 0 && (
        <Typography variant="body2">
          Also attached: the {documents.label} of {attached.map((cat) => `${cat.name} (${cat.count})`).join(" and ")}.
        </Typography>
      )}
      {documents.missing.length > 0 && (
        <Alert severity="warning">
          {documents.missing.join(" and ")} {documents.missing.length === 1 ? "has" : "have"} no {documents.label} in Oriel, so none are attached. The email does not mention it. Add them on the cat's page first if the adopter should get them.
        </Alert>
      )}
    </Stack>
  );
}

export default AdoptionContractCard;
