import { useEffect, useState } from "react";
import { Alert, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Stack, TextField, Typography } from "@mui/material";

import useDateFormat from "../../hooks/useDateFormat";
import ApplicantEmailPreview from "./ApplicantEmailPreview";
import { getApplicantEmails, sendApplicantEmail, sendRefereeRequest } from "../../services/ApplicantFlowService";

const PURPOSE_LABEL = { form2: "Second form", video: "Home video", referee: "Reference" };

// What a link is waiting for, in words.
function linkStatus(link) {
  if (link.usedAt) return { label: "Answered", color: "success" };
  if (link.revokedAt) return { label: "Replaced", color: "default" };
  if (new Date(link.expiresAt) < new Date()) return { label: "Expired", color: "warning" };
  if (link.openedAt) return { label: "Opened", color: "info" };

  return { label: "Sent", color: "default" };
}

// "Email applicant": the emails a volunteer sends from Oriel in IBKT's voice (client brief, 30 Nov 2026): book Call 1,
// the home video, the second form, a request for more information, an update, and each referee's request. They come
// from the shared IBKT address with the volunteer's name. Shows what was sent and whether it was answered.
function EmailApplicantButton({ applicationId, applicantName }) {
  const { formatDate } = useDateFormat();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(null);
  const [message, setMessage] = useState("");
  const [writing, setWriting] = useState(null);
  const [working, setWorking] = useState(null);
  const [notice, setNotice] = useState(null);

  // Counted up after a send, so the lists load again.
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!open) return undefined;

    let cancelled = false;

    getApplicantEmails(applicationId)
      .then((data) => !cancelled && setState(data))
      .catch((err) => !cancelled && setNotice({ severity: "error", text: err.message }));

    return () => {
      cancelled = true;
    };
  }, [open, applicationId, reloadKey]);

  async function run(key, work, done) {
    setWorking(key);
    setNotice(null);

    try {
      await work();
      setNotice({ severity: "success", text: done });
      setWriting(null);
      setMessage("");
      setReloadKey((key) => key + 1);
    } catch (err) {
      setNotice({ severity: "error", text: err.message });
    } finally {
      setWorking(null);
    }
  }

  // The milestone updates come last, under their own heading, with what suits now and what was already sent.
  const all = state?.templates ?? [];
  const templates = [...all.filter((item) => item.group !== "milestone"), ...all.filter((item) => item.group === "milestone")];
  const firstMilestone = templates.find((item) => item.group === "milestone")?.key;

  return (
    <>
      <Button variant="outlined" onClick={() => setOpen(true)}>
        Email applicant
      </Button>

      <Dialog open={open} onClose={() => !working && setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Email {applicantName}</DialogTitle>

        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">
              Sent to {state?.email || "the applicant"} from IBKT, with your first name on it. The wording is a draft until Mia approves it.
            </Typography>

            {notice && <Alert severity={notice.severity}>{notice.text}</Alert>}

            {templates.map((template) => {
              const blocked = template.key === "booking" && state && !state.bookingConfigured;

              return (
                <Stack key={template.key} spacing={1}>
                  {template.key === firstMilestone && (
                    <>
                      <Divider />
                      <Typography variant="subtitle2">Updates at each milestone</Typography>
                      <Typography variant="caption" color="text.secondary">
                        Short IBKT emails to the adopter, each with room for a personal note.
                      </Typography>
                    </>
                  )}
                  {writing === template.key ? (
                    <>
                      <TextField
                        label={template.optionalMessage ? `${template.label}: a personal note (optional)` : template.label}
                        helperText={template.optionalMessage ? `${template.note} Leave the note empty to send the email as it is.` : "Write it as you would to the applicant. Leave a blank line between paragraphs. The greeting and sign-off are added."}
                        multiline
                        minRows={template.optionalMessage ? 2 : 4}
                        value={message}
                        onChange={(event) => setMessage(event.target.value)}
                        slotProps={{ htmlInput: { maxLength: 3000 } }}
                        autoFocus
                      />
                      <Typography variant="caption" color="text.secondary">
                        This is the email the applicant will get.
                      </Typography>
                      <ApplicantEmailPreview applicationId={applicationId} template={template.key} message={message} />
                      <Stack direction="row" spacing={1}>
                        <Button variant="contained" disabled={(!template.optionalMessage && !message.trim()) || Boolean(working)} onClick={() => run(template.key, () => sendApplicantEmail(applicationId, template.key, message), "Email sent.")}>
                          Send
                        </Button>
                        <Button onClick={() => setWriting(null)} disabled={Boolean(working)}>
                          Cancel
                        </Button>
                      </Stack>
                    </>
                  ) : (
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                      <Button
                        variant="outlined"
                        disabled={Boolean(working) || blocked}
                        onClick={() => {
                          setWriting(template.key);
                          setMessage("");
                        }}
                      >
                        {working === template.key ? "Sending..." : template.label}
                      </Button>
                      {template.group === "milestone" && state?.suggested?.includes(template.key) && !state?.sent?.[template.key] && <Chip size="small" color="primary" label="Suggested now" />}
                      {template.group === "milestone" && state?.sent?.[template.key] && <Chip size="small" variant="outlined" label={`Sent ${formatDate(new Date(state.sent[template.key]))}`} />}
                      {blocked && (
                        <Typography variant="caption" color="text.secondary">
                          The booking link is not set up yet.
                        </Typography>
                      )}
                      {template.key === "references" && state?.formVersion === "uae" && (
                        <Typography variant="caption" color="text.secondary">
                          Sends the UAE version, with the adoption agreement.
                        </Typography>
                      )}
                    </Stack>
                  )}
                </Stack>
              );
            })}

            <Divider />

            <Typography variant="subtitle2">References</Typography>

            {(state?.referees ?? []).length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No referees on the application yet. They arrive with the second form.
              </Typography>
            ) : (
              state.referees.map((referee) => {
                const link = (state.links ?? []).find((item) => item.purpose === "referee" && item.refereeSlot === referee.slot && !item.revokedAt);
                const status = link ? linkStatus(link) : null;

                return (
                  <Stack key={referee.slot} direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
                    <Typography variant="body2" sx={{ flex: 1, minWidth: 160 }}>
                      {referee.name || `Referee ${referee.slot}`}
                      {referee.email ? ` (${referee.email})` : " (no email)"}
                    </Typography>
                    {status && <Chip size="small" label={link.remindersSent ? `${status.label}, ${link.remindersSent} reminder${link.remindersSent === 1 ? "" : "s"}` : status.label} color={status.color} />}
                    <Button
                      size="small"
                      disabled={!referee.email || Boolean(working) || Boolean(link?.usedAt)}
                      onClick={() => run(`referee${referee.slot}`, () => sendRefereeRequest(applicationId, referee.slot), `Request sent to ${referee.name || `referee ${referee.slot}`}.`)}
                    >
                      {link ? "Send again" : "Send request"}
                    </Button>
                  </Stack>
                );
              })
            )}

            <Divider />

            <Typography variant="subtitle2">Links sent</Typography>

            {(state?.links ?? []).filter((link) => link.purpose !== "referee").length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                Nothing sent yet.
              </Typography>
            ) : (
              state.links
                .filter((link) => link.purpose !== "referee")
                .map((link) => {
                  const status = linkStatus(link);

                  return (
                    <Stack key={link.id} direction="row" spacing={1} sx={{ alignItems: "center" }}>
                      <Typography variant="body2" sx={{ flex: 1 }}>
                        {PURPOSE_LABEL[link.purpose]}, sent {formatDate(link.createdAt)}
                        {link.createdByName ? ` by ${link.createdByName}` : ""}
                      </Typography>
                      <Chip size="small" label={link.remindersSent ? `${status.label}, ${link.remindersSent} reminder${link.remindersSent === 1 ? "" : "s"}` : status.label} color={status.color} />
                    </Stack>
                  );
                })
            )}

            <Typography variant="caption" color="text.secondary">
              Oriel reminds the applicant and the referees every 3 days, up to 3 times. After that the Case Owner and Mia get a notification.
            </Typography>
          </Stack>
        </DialogContent>

        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={Boolean(working)}>
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

export default EmailApplicantButton;
