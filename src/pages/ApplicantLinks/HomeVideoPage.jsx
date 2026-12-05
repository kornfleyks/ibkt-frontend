import { useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Alert, Button, LinearProgress, Stack, Typography } from "@mui/material";

import AuthLayout from "../../layouts/AuthLayout/AuthLayout";
import { uploadHomeVideo } from "../../services/ApplicantFlowService";
import { INVALID_LINK, LinkMessage } from "./LinkShell";
import useLinkContext from "./useLinkContext";

const EXTENSIONS = ["mp4", "mov", "m4v", "webm"];

// The home video, opened from the emailed link: the applicant chooses a video and it goes straight onto their record.
function HomeVideoPage() {
  const { code } = useParams();
  const { state, context } = useLinkContext("home-video", code);
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const input = useRef(null);

  if (state === "loading") return <LinkMessage title="Your home video" loading />;
  if (state === "invalid") return <LinkMessage title="Your home video">{INVALID_LINK}</LinkMessage>;
  if (done || context.used) return <LinkMessage title="Thank you">We have your video, thank you. One of our volunteers will watch it and be in touch.</LinkMessage>;

  function choose(event) {
    const chosen = event.target.files?.[0] ?? null;
    const extension = chosen?.name.split(".").pop().toLowerCase();

    setError(null);

    if (chosen && !EXTENSIONS.includes(extension)) {
      setFile(null);
      setError(`Please choose a video file (${EXTENSIONS.join(", ")}).`);
    } else if (chosen && chosen.size > context.maxMb * 1024 * 1024) {
      setFile(null);
      setError(`That video is larger than ${context.maxMb} MB. A shorter clip, or a lower quality setting on your phone, will fit.`);
    } else {
      setFile(chosen);
    }
  }

  async function send() {
    setError(null);
    setProgress(0);

    try {
      await uploadHomeVideo(code, file, setProgress);
      setDone(true);
    } catch (err) {
      setError(err.message);
      setProgress(null);
    }
  }

  const sending = progress !== null;

  return (
    <AuthLayout title="Your home video" width={560} brand="ibkt">
      <Stack spacing={2.5}>
        <Typography>
          Hi {context.firstName}, a short phone video of your home is perfect. Walk through the rooms the cat would use, and show where they would eat, sleep and use a litter tray, and any garden or balcony. Two or three minutes is plenty.
        </Typography>

        <input ref={input} type="file" accept="video/*" hidden onChange={choose} disabled={sending} />

        <Button variant="outlined" onClick={() => input.current?.click()} disabled={sending}>
          {file ? "Choose a different video" : "Choose a video"}
        </Button>

        {file && (
          <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
            {file.name} ({(file.size / (1024 * 1024)).toFixed(1)} MB)
          </Typography>
        )}

        {sending && (
          <Stack spacing={0.5}>
            <LinearProgress variant="determinate" value={Math.round(progress * 100)} />
            <Typography variant="caption" color="text.secondary">
              {progress < 1 ? `Sending ${Math.round(progress * 100)}%. Please keep this page open.` : "Almost done..."}
            </Typography>
          </Stack>
        )}

        {error && <Alert severity="error">{error}</Alert>}

        <Button variant="contained" onClick={send} disabled={!file || sending}>
          Send my video
        </Button>
      </Stack>
    </AuthLayout>
  );
}

export default HomeVideoPage;
