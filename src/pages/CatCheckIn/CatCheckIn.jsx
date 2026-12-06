import { useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, FormControl, FormControlLabel, FormHelperText, FormLabel, Radio, RadioGroup, Stack, TextField, Typography } from '@mui/material';
import { useParams } from 'react-router-dom';

import IbktMark from '../../components/Brand/IbktMark';
import BrandFooter from '../../components/Brand/BrandFooter';
import SectionCard from '../../components/Common/SectionCard';
import { CHECKIN_QUESTIONS, STILL_WITH, checkInErrors } from '../../constants/catCheckIn';
import { PORTAL_FILE_RULES, fileProblem } from '../../constants/rescuerPortal';
import { getCheckIn, submitCheckIn, uploadCheckInFile } from '../../services/CheckInService';

const FILE_KINDS = ['photos', 'videos', 'medicalDocuments'];

function Frame({ children }) {
    return (
        <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
            <Box component="main" sx={{ flex: 1, width: '100%', maxWidth: 640, mx: 'auto', px: 2.5, py: 4 }}>
                <Stack spacing={3} sx={{ alignItems: 'center' }}>
                    <IbktMark height={120} />

                    {children}
                </Stack>
            </Box>

            <BrandFooter showOriel={false} />
        </Box>
    );
}

// The check-in about a listed cat (Form C, docs/cat-checkins.md), opened from the email at
// /cat-update/:code. No sign-in: the Rescue Partner can forward the link to the foster. It
// shows the IBKT logo and never mentions Oriel. What is sent waits for Mia, nothing on the cat
// changes until she accepts it.
function CatCheckIn() {
    const { code } = useParams();
    const [info, setInfo] = useState(null);
    const [gone, setGone] = useState(null);
    const [answers, setAnswers] = useState({});
    const [errors, setErrors] = useState({});
    const [sending, setSending] = useState(false);
    const [error, setError] = useState(null);
    const [done, setDone] = useState(false);
    const [uploading, setUploading] = useState(null);
    const [added, setAdded] = useState(0);
    const [fileError, setFileError] = useState({});

    useEffect(() => {
        let cancelled = false;

        getCheckIn(code)
            .then((data) => {
                if (cancelled) return;

                setInfo(data);
                setAdded(data.filesAdded);
                setDone(data.answered);
            })
            .catch((err) => {
                console.error('Failed to open the check-in:', err);

                if (!cancelled) setGone(err.message || 'This link does not work.');
            });

        return () => {
            cancelled = true;
        };
    }, [code]);

    function setAnswer(key, value) {
        setAnswers((current) => ({ ...current, [key]: value }));
        setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
    }

    async function handleSend() {
        const found = checkInErrors(answers);

        setErrors(found);

        if (Object.keys(found).length > 0) {
            setError('Check the highlighted answers.');
            return;
        }

        setSending(true);
        setError(null);

        try {
            await submitCheckIn(code, answers);
            setDone(true);
        } catch (err) {
            console.error('Failed to send the check-in:', err);
            setError(err.message || 'Failed to send. Please try again.');
        } finally {
            setSending(false);
        }
    }

    // A file is checked when it is chosen, then uploaded at once, one at a time.
    async function handleFiles(kind, fileList) {
        const chosen = Array.from(fileList);
        const problem = chosen.map((file) => fileProblem(kind, file)).find(Boolean);

        setFileError((current) => ({ ...current, [kind]: problem ?? undefined }));

        if (problem) return;

        const failed = [];

        for (const [index, file] of chosen.entries()) {
            setUploading(`Uploading ${file.name} (${index + 1} of ${chosen.length})...`);

            try {
                await uploadCheckInFile(code, kind, file);
                setAdded((count) => count + 1);
            } catch (err) {
                console.error(`Failed to upload ${file.name}:`, err);
                failed.push(file.name);
            }
        }

        setUploading(null);
        setFileError((current) => ({ ...current, [kind]: failed.length ? `These did not upload: ${failed.join(', ')}. Try again.` : undefined }));
    }

    if (gone) {
        return (
            <Frame>
                <Typography variant="h2" component="h1" sx={{ textAlign: 'center', fontSize: { xs: '2rem', sm: '2.5rem' } }}>
                    How is your cat doing?
                </Typography>
                <Alert severity="warning" sx={{ width: '100%' }}>
                    {gone}
                </Alert>
            </Frame>
        );
    }

    if (!info) {
        return (
            <Frame>
                <CircularProgress sx={{ color: 'text.secondary' }} />
            </Frame>
        );
    }

    if (done) {
        return (
            <Frame>
                <Typography variant="h2" component="h1" sx={{ textAlign: 'center', fontSize: { xs: '2rem', sm: '2.5rem' } }}>
                    Thank you
                </Typography>
                <Alert severity="success" sx={{ width: '100%' }}>
                    We have your news about {info.catName}. IBKT will have a look. Thank you for looking after {info.catName}.
                </Alert>
            </Frame>
        );
    }

    const busy = sending || uploading !== null;

    return (
        <Frame>
            <Typography variant="h2" component="h1" sx={{ textAlign: 'center', fontSize: { xs: '2rem', sm: '2.5rem' } }}>
                How {info.group ? 'are' : 'is'} {info.catName} doing?
            </Typography>

            <Typography sx={{ textAlign: 'center', fontSize: '1.0625rem', lineHeight: 1.6 }}>
                It takes about two minutes. You do not need an account, and you can pass this link to whoever looks after {info.catName} every day.
            </Typography>

            <Stack spacing={2} sx={{ width: '100%' }}>
                <SectionCard>
                    <Stack spacing={2}>
                        {CHECKIN_QUESTIONS.filter((question) => !question.showIf || question.showIf(answers)).map((question) => {
                            if (question.input === 'choice') {
                                return (
                                    <FormControl key={question.key} error={Boolean(errors[question.key])} disabled={busy}>
                                        <FormLabel>{info.group ? 'Are' : 'Is'} {info.catName} still with you and available for adoption?</FormLabel>
                                        <RadioGroup value={answers.stillWith ?? ''} onChange={(event) => setAnswer('stillWith', event.target.value)}>
                                            {question.options.map((option) => (
                                                <FormControlLabel key={option} value={option} control={<Radio />} label={option === STILL_WITH.YES ? 'Yes' : option} />
                                            ))}
                                        </RadioGroup>
                                        {errors.stillWith && <FormHelperText>{errors.stillWith}</FormHelperText>}
                                    </FormControl>
                                );
                            }

                            const label = typeof question.label === 'function' ? question.label(info.catName, info.group) : question.label;

                            return (
                                <TextField
                                    key={question.key}
                                    fullWidth
                                    size="small"
                                    required={question.required}
                                    multiline={question.input === 'longText'}
                                    minRows={question.input === 'longText' ? 2 : undefined}
                                    label={label}
                                    value={answers[question.key] ?? ''}
                                    disabled={busy}
                                    error={Boolean(errors[question.key])}
                                    helperText={errors[question.key]}
                                    onChange={(event) => setAnswer(question.key, event.target.value)}
                                    slotProps={{ inputLabel: { shrink: answers[question.key] ? true : undefined } }}
                                />
                            );
                        })}
                    </Stack>
                </SectionCard>

                <SectionCard title="New photos, videos or vet reports">
                    <Stack spacing={1.5}>
                        {FILE_KINDS.map((kind) => {
                            const rule = PORTAL_FILE_RULES[kind];

                            return (
                                <Box key={kind}>
                                    <Button component="label" variant="outlined" size="small" disabled={busy}>
                                        Add {rule.label.toLowerCase()}
                                        <input
                                            type="file"
                                            hidden
                                            multiple
                                            accept={rule.accept}
                                            onChange={(event) => {
                                                handleFiles(kind, event.target.files);
                                                event.target.value = '';
                                            }}
                                        />
                                    </Button>

                                    <Typography variant="caption" color={fileError[kind] ? 'error' : 'text.secondary'} sx={{ ml: 1 }}>
                                        {fileError[kind] ?? `${rule.maxBytes / (1024 * 1024)} MB each`}
                                    </Typography>
                                </Box>
                            );
                        })}

                        <Typography variant="caption" color="text.secondary">
                            {added} file(s) added so far. A video over 20 MB will not upload: on a phone, trim it to about 15 seconds first.
                        </Typography>

                        {uploading && <Alert severity="info">{uploading}</Alert>}
                    </Stack>
                </SectionCard>

                {error && <Alert severity="error">{error}</Alert>}

                <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
                    <Button variant="contained" size="large" onClick={handleSend} disabled={busy}>
                        {sending ? 'Sending...' : 'Send'}
                    </Button>
                </Stack>
            </Stack>
        </Frame>
    );
}

export default CatCheckIn;
