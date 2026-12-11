import { useEffect, useState } from "react";
import { Alert, Box, Chip, Stack, Typography } from "@mui/material";

import { previewApplicantEmail } from "../../services/ApplicantFlowService";

const TYPING_PAUSE_MS = 400;

// The email as the applicant will read it, with the personal note in place. It loads again shortly after the note
// changes. The personal link of a button is made only when the email is sent, so a button shows its label only.
function ApplicantEmailPreview({ applicationId, template, message }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    const timer = setTimeout(() => {
      previewApplicantEmail(applicationId, template, message)
        .then((data) => {
          if (cancelled) return;

          setPreview(data);
          setError(null);
        })
        .catch((err) => !cancelled && setError(err.message));
    }, TYPING_PAUSE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [applicationId, template, message]);

  if (error) return <Alert severity="error">The preview could not be loaded: {error}</Alert>;
  if (!preview) return <Typography variant="body2" color="text.secondary">Loading the preview...</Typography>;

  return (
    <Box sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 1.5, bgcolor: "background.default" }}>
      <Stack spacing={1}>
        <Typography variant="subtitle2">Subject: {preview.subject}</Typography>
        {preview.paragraphs.map((paragraph, index) => (
          <Typography key={`p${index}`} variant="body2" sx={{ whiteSpace: "pre-line" }}>
            {paragraph}
          </Typography>
        ))}
        {preview.buttons.map((label) => (
          <Box key={label}>
            <Chip size="small" color="primary" label={label} />
          </Box>
        ))}
        {preview.after.map((paragraph, index) => (
          <Typography key={`a${index}`} variant="body2">
            {paragraph}
          </Typography>
        ))}
        <Typography variant="body2">{preview.signOff}</Typography>
      </Stack>
    </Box>
  );
}

export default ApplicantEmailPreview;
