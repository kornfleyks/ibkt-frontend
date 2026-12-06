import { useState } from "react";
import { useParams } from "react-router-dom";
import { Alert, Box, Button, Checkbox, CircularProgress, FormControlLabel, FormHelperText, Stack, TextField, Typography } from "@mui/material";

import AuthLayout from "../../layouts/AuthLayout/AuthLayout";
import { signContract } from "../../services/AdoptionContractService";
import { INVALID_LINK, LinkMessage } from "./LinkShell";
import useLinkContext from "./useLinkContext";

// One block of the agreement as the server sends it (server/contracts/terms.js): a heading, a paragraph, rows of label and
// value, or a small table.
function Block({ block }) {
  if (block.type === "h2") return <Typography variant="h6" sx={{ mt: 2, fontWeight: 700 }}>{block.text}</Typography>;
  if (block.type === "h3") return <Typography variant="subtitle1" sx={{ mt: 1, fontWeight: 700 }}>{block.text}</Typography>;
  if (block.type === "p") return <Typography variant="body2" sx={{ fontWeight: block.bold ? 700 : 400 }}>{block.text}</Typography>;

  if (block.type === "kv" || block.type === "table") {
    const rows = block.type === "table" ? [block.header, ...block.rows] : block.rows;

    return (
      <Box>
        {rows.map(([label, value], index) => (
          <Stack key={`${label}-${index}`} direction="row" spacing={2} sx={{ py: 0.5, borderBottom: 1, borderColor: "divider" }}>
            <Typography variant="body2" sx={{ width: { xs: 120, sm: 190 }, flexShrink: 0, fontWeight: 600 }}>
              {label}
            </Typography>
            <Typography variant="body2" sx={{ wordBreak: "break-word" }}>
              {value}
            </Typography>
          </Stack>
        ))}
      </Box>
    );
  }

  return null;
}

// The final adoption contract for an adopter, opened from the emailed link (client brief, row 4.1). The adopter reads it, types
// their full name as their signature and agrees. Oriel then keeps the signed copy and emails it to them.
function ContractPage() {
  const { code } = useParams();
  const { state, context } = useLinkContext("contract", code);
  const [signature, setSignature] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [fields, setFields] = useState({});
  const [done, setDone] = useState(false);

  if (state === "loading") return <LinkMessage title="Adoption contract" loading />;
  if (state === "invalid") return <LinkMessage title="Adoption contract">{INVALID_LINK}</LinkMessage>;

  if (done || context.alreadySigned) {
    return (
      <LinkMessage title="Thank you">
        {done ? "Your contract is signed. We have emailed you a copy to keep." : "This contract is already signed. Thank you."}
      </LinkMessage>
    );
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});

    try {
      await signContract(code, signature, agree);
      setDone(true);
    } catch (err) {
      setError(err.message || "We could not save your signature.");
      setFields(err.fields ?? {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title={context.title} width={820} brand="ibkt">
      <Stack spacing={1.5} component="form" onSubmit={submit} noValidate>
        <Typography variant="body2" color="text.secondary">
          Please read the whole contract, then sign at the bottom. It is between Itty Bitty Kitty Tails Ltd. and {context.adopterName} ({context.lawLabel}). A copy is also attached to the email we sent you.
        </Typography>

        <Box sx={{ maxHeight: { xs: 420, md: 520 }, overflowY: "auto", p: 2, border: 1, borderColor: "divider", borderRadius: 1 }}>
          <Stack spacing={1}>
            {context.blocks.map((block, index) => (
              <Block key={index} block={block} />
            ))}
          </Stack>
        </Box>

        <Typography variant="body2">
          Signed for Itty Bitty Kitty Tails Ltd. by {context.signedBy}.
        </Typography>

        {error && <Alert severity="error">{error}</Alert>}

        <TextField label="Your full name, as your signature" value={signature} onChange={(event) => setSignature(event.target.value)} error={Boolean(fields.signature)} helperText={fields.signature || "Type your full name."} disabled={busy} fullWidth autoComplete="name" />

        <Box>
          <FormControlLabel control={<Checkbox checked={agree} onChange={(event) => setAgree(event.target.checked)} disabled={busy} />} label="I have read the contract and I agree to it." />
          {fields.agree && <FormHelperText error>{fields.agree}</FormHelperText>}
        </Box>

        <Button type="submit" variant="contained" disabled={busy || !agree || signature.trim().length < 3}>
          {busy ? <CircularProgress size={20} sx={{ color: "inherit" }} /> : "Sign the contract"}
        </Button>
      </Stack>
    </AuthLayout>
  );
}

export default ContractPage;
