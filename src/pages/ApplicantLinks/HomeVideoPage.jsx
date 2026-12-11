import { useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Alert, Button, IconButton, LinearProgress, Stack, Typography } from "@mui/material";
import { CloseIcon } from "../../components/icons";
import AuthLayout from "../../layouts/AuthLayout/AuthLayout";
import { finishHomeVideos, uploadHomeVideo } from "../../services/ApplicantFlowService";
import { INVALID_LINK, LinkMessage } from "./LinkShell";
import useLinkContext from "./useLinkContext";

const EXTENSIONS = ["mp4", "mov", "m4v", "webm"];

const sizeText = (file) => `${(file.size / (1024 * 1024)).toFixed(1)} MB`;

// The home video, opened from the emailed link (client decision of 9 Dec 2026): up to 3 videos on one link, each up to
// the size limit. Send uploads them one after the other, then closes the link. Videos that arrived before a dropped
// connection are kept: coming back to the link shows them, and only the rest can be added.
function HomeVideoPage() {
  const { code } = useParams();
  const { state, context } = useLinkContext("home-video", code);
  const [files, setFiles] = useState([]);
  const [uploaded, setUploaded] = useState(0);
  const [current, setCurrent] = useState(null);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const input = useRef(null);

  if (state === "loading") return <LinkMessage title="Your home video" loading />;
  if (state === "invalid") return <LinkMessage title="Your home video">{INVALID_LINK}</LinkMessage>;
  if (done || context.used) return <LinkMessage title="Thank you">We have your videos, thank you. One of our volunteers will watch them and be in touch.</LinkMessage>;

  const already = (context.received ?? 0) + uploaded;
  const room = Math.max(0, context.maxVideos - already - files.length);
  const sending = current !== null;

  function choose(event) {
    const chosen = Array.from(event.target.files ?? []);

    event.target.value = "";
    setError(null);

    const problems = [];
    const accepted = [];

    for (const file of chosen) {
      const extension = file.name.split(".").pop().toLowerCase();

      if (!EXTENSIONS.includes(extension)) problems.push(`${file.name} is not a video file (${EXTENSIONS.join(", ")}).`);
      else if (file.size > context.maxMb * 1024 * 1024) problems.push(`${file.name} is larger than ${context.maxMb} MB. A shorter clip, or a lower quality setting on your phone, will fit.`);
      else if (accepted.length < room) accepted.push(file);
      else problems.push(`You can send up to ${context.maxVideos} videos, so ${file.name} was not added.`);
    }

    setFiles((list) => [...list, ...accepted]);
    if (problems.length) setError(problems.join(" "));
  }

  async function send() {
    setError(null);

    let left = files;

    try {
      for (const file of files) {
        setCurrent({ name: file.name, progress: 0 });
        await uploadHomeVideo(code, file, (progress) => setCurrent({ name: file.name, progress }));
        left = left.slice(1);
        setFiles(left);
        setUploaded((count) => count + 1);
      }

      setCurrent({ name: null, progress: 1 });
      await finishHomeVideos(code);
      setDone(true);
    } catch (err) {
      setError(`${err.message} The videos that arrived are kept. Press Send to try the rest again.`);
    } finally {
      setCurrent(null);
    }
  }

  return (
    <AuthLayout title="Your home video" width={560} brand="ibkt">
      <Stack spacing={2.5}>
        <Typography>
          Hi {context.firstName}, a short phone video of your home is perfect. Walk through the rooms the cat would use, and show where they would eat, sleep and use a litter tray, and any garden or balcony. Two or three minutes is plenty.
        </Typography>

        <Typography variant="body2" color="text.secondary">
          You can send up to {context.maxVideos} videos, each up to {context.maxMb} MB. When you press Send, this link closes.
        </Typography>

        {already > 0 && (
          <Alert severity="success">
            We already have {already} video{already === 1 ? "" : "s"} from you.
          </Alert>
        )}

        <input ref={input} type="file" accept="video/*" multiple hidden onChange={choose} disabled={sending} />

        {files.map((file, index) => (
          <Stack key={`${file.name}-${index}`} direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <Typography variant="body2" sx={{ flex: 1, overflowWrap: "anywhere" }}>
              {file.name} ({sizeText(file)})
            </Typography>
            <IconButton size="small" aria-label={`Remove ${file.name}`} disabled={sending} onClick={() => setFiles((list) => list.filter((_, at) => at !== index))}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
        ))}

        {room > 0 && (
          <Button variant="outlined" onClick={() => input.current?.click()} disabled={sending}>
            {files.length || already ? "Add another video" : "Choose a video"}
          </Button>
        )}

        {sending && (
          <Stack spacing={0.5}>
            <LinearProgress variant="determinate" value={Math.round(current.progress * 100)} />
            <Typography variant="caption" color="text.secondary">
              {current.name ? `Sending ${current.name}: ${Math.round(current.progress * 100)}%. Please keep this page open.` : "Almost done..."}
            </Typography>
          </Stack>
        )}

        {error && <Alert severity="error">{error}</Alert>}

        <Button variant="contained" onClick={send} disabled={sending || (files.length === 0 && already === 0)}>
          Send
        </Button>
      </Stack>
    </AuthLayout>
  );
}

export default HomeVideoPage;
