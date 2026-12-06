import { useState } from "react";
import { useParams } from "react-router-dom";
import { Alert, Button, CircularProgress, FormControl, FormControlLabel, Radio, RadioGroup, Stack, TextField, Typography } from "@mui/material";

import AuthLayout from "../../layouts/AuthLayout/AuthLayout";
import { answerCollection } from "../../services/FlightsService";
import { INVALID_LINK, LinkMessage } from "./LinkShell";
import useLinkContext from "./useLinkContext";

const joinNames = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "your cat"));

// How the adopter will collect the cat (client brief, 30 Nov 2026, section 5, Form E). Only the options of the adopter's country
// are shown. The link can be opened again to change the choice.
function CollectionPage() {
  const { code } = useParams();
  const { state, context } = useLinkContext("collection", code);
  const [choice, setChoice] = useState(null);
  const [note, setNote] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  if (state === "loading") return <LinkMessage title="Collecting your cat" loading />;
  if (state === "invalid") return <LinkMessage title="Collecting your cat">{INVALID_LINK}</LinkMessage>;

  const names = joinNames(context.catNames);
  const picked = choice ?? context.choice ?? "";
  const text = note ?? context.note ?? "";

  if (done) return <LinkMessage title="Thank you">We have your choice for collecting {names}. If you need to change it, open the link in your email again.</LinkMessage>;

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      await answerCollection(code, picked, text);
      setDone(true);
    } catch (err) {
      setError(err.message || "We could not save your choice. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout title={`How will you collect ${names}?`} width={560} brand="ibkt">
      <form onSubmit={submit}>
        <Stack spacing={3}>
          <Typography variant="body2">Please choose the option that suits you best. These are the choices for your area.</Typography>

          {error && <Alert severity="error">{error}</Alert>}

          <FormControl>
            <RadioGroup value={picked} onChange={(event) => setChoice(event.target.value)}>
              {context.options.map((option) => (
                <FormControlLabel
                  key={option.key}
                  value={option.key}
                  control={<Radio />}
                  sx={{ alignItems: "flex-start", mb: 1.5 }}
                  label={
                    <Stack>
                      <Typography sx={{ fontWeight: 600 }}>{option.label}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {option.detail}
                      </Typography>
                    </Stack>
                  }
                />
              ))}
            </RadioGroup>
          </FormControl>

          <TextField label="A note for us (optional)" value={text} onChange={(event) => setNote(event.target.value)} multiline minRows={2} slotProps={{ htmlInput: { maxLength: 500 } }} />

          <Button type="submit" variant="contained" size="large" disabled={busy || !picked}>
            {busy ? <CircularProgress size={22} sx={{ color: "inherit" }} /> : "Save my choice"}
          </Button>
        </Stack>
      </form>
    </AuthLayout>
  );
}

export default CollectionPage;
