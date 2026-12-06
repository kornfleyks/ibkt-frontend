import { useEffect, useState } from "react";
import { Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Stack, Typography } from "@mui/material";
import { getCatFileLinks } from "../../../services/CatsService";

// A preview of an advert as it is likely to look on the website: the front window card, then the full
// profile with the photos, the video and the compatibility. It is only an approximation: the real layout is
// the website's. Photos and videos are the ones on the cat now. `advert` is { tagline, frontWindow, body,
// factsLine, availability }.
const IMAGE = ["jpg", "jpeg", "png", "gif", "webp"];
const VIDEO = ["mp4", "m4v", "mov", "webm"];

const ANSWER = { Yes: "Yes", No: "No", Sometimes: "Maybe", Unknown: "To confirm" };

function compatibility(cat) {
  const answer = (reaction, fallback) => reaction || ANSWER[fallback] || "To confirm";

  return [
    ["Children", answer(cat.reactionChildren, cat.childFriendly)],
    ["Other cats", answer(cat.reactionOtherCats, cat.catFriendly)],
    ["Dogs", answer(cat.reactionDogs, cat.dogFriendly)],
    ["Indoor or outdoor", cat.indoorOnly === "Yes" ? "Indoor only" : cat.indoorOnly === "No" ? "Safe outdoor access" : "To confirm"],
  ];
}

function AdvertPreview({ cat, group, advert, onClose }) {
  const [files, setFiles] = useState(null);
  // A bonded group has one advert: its name is every cat's name and the photos are those of every cat.
  const ids = (group ?? [{ id: cat.id }]).map((member) => member.id);
  const idsKey = ids.join(",");
  const title = group ? group.map((member) => member.name).join(" and ") : cat.name;

  useEffect(() => {
    let cancelled = false;

    Promise.all(idsKey.split(",").map((id) => getCatFileLinks(id)))
      .then((all) => !cancelled && setFiles({ photos: all.flatMap((data) => data.photos ?? []), videos: all.flatMap((data) => data.videos ?? []) }))
      .catch((err) => {
        console.error("Failed to load the files for the preview:", err);

        if (!cancelled) setFiles({ photos: [], videos: [] });
      });

    return () => {
      cancelled = true;
    };
  }, [idsKey]);

  const extension = (file) => String(file.extension ?? "").toLowerCase();
  const photos = (files?.photos ?? []).filter((file) => file.url && IMAGE.includes(extension(file)));
  const video = (files?.videos ?? []).find((file) => file.url && VIDEO.includes(extension(file)));

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontSize: "1rem" }}>Preview: how the advert may look on the website</DialogTitle>

      <DialogContent dividers sx={{ bgcolor: "action.hover" }}>
        <Typography variant="overline" color="text.secondary">
          Front window card
        </Typography>

        <Box sx={{ maxWidth: 360, bgcolor: "background.paper", borderRadius: 2, overflow: "hidden", border: 1, borderColor: "divider", mb: 3 }}>
          {photos[0] ? <Box component="img" src={photos[0].url} alt={title} sx={{ width: "100%", height: 220, objectFit: "cover", display: "block" }} /> : <Box sx={{ height: 120, display: "grid", placeItems: "center", color: "text.secondary" }}>No photo yet</Box>}

          <Box sx={{ p: 2 }}>
            <Typography variant="h6">
              {title} | {advert.tagline}
            </Typography>
            <Typography variant="body2" sx={{ mt: 1 }}>
              {advert.frontWindow}
            </Typography>
          </Box>
        </Box>

        <Typography variant="overline" color="text.secondary">
          Full profile
        </Typography>

        <Box sx={{ bgcolor: "background.paper", borderRadius: 2, border: 1, borderColor: "divider", p: { xs: 2, sm: 3 } }}>
          {files === null ? (
            <CircularProgress size={22} />
          ) : photos.length > 0 ? (
            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: 1, mb: 2 }}>
              {photos.map((file) => (
                <Box key={file.assetId} component="img" src={file.url} alt={file.name} loading="lazy" sx={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 1 }} />
              ))}
            </Box>
          ) : null}

          {video && <Box component="video" src={video.url} controls preload="metadata" playsInline sx={{ width: "100%", maxHeight: 360, borderRadius: 1, bgcolor: "common.black", mb: 2 }} />}

          <Typography variant="h5" component="h2">
            {title} | {advert.tagline}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {advert.availability}
          </Typography>
          <Typography variant="body2" sx={{ mt: 1, fontWeight: 600, whiteSpace: "pre-line" }}>
            {advert.factsLine}
          </Typography>

          {!group && (
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", my: 2 }}>
              {compatibility(cat).map(([label, value]) => (
                <Chip key={label} size="small" variant="outlined" label={`${label}: ${value}`} />
              ))}
            </Stack>
          )}

          <Divider sx={{ mb: 2 }} />

          <Typography sx={{ whiteSpace: "pre-wrap" }}>{advert.body}</Typography>
        </Box>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

export default AdvertPreview;
