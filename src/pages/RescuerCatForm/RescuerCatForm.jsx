import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink, useLocation, useParams } from 'react-router-dom';
import { Alert, Box, Button, Checkbox, CircularProgress, FormControlLabel, IconButton, Stack, TextField, Typography } from '@mui/material';

import PageHeader from '../../components/PageHeader';
import useDateFormat from '../../hooks/useDateFormat';
import { CloseIcon } from '../../components/icons';
import SectionCard from '../../components/Common/SectionCard';
import SubmittedFiles from '../../components/Common/SubmittedFiles';
import CatProfileFields from '../../components/CatForm/CatProfileFields';
import AskFosterButton from '../../components/CatForm/AskFosterButton';
import FosterInvitationNote from '../../components/CatForm/FosterInvitationNote';
import { PROFILE_FIELDS, profileValueError, splitMulti } from '../../constants/catProfile';
import { PORTAL_CONTACT_EMAIL, PORTAL_FILE_RULES, DOCUMENT_KINDS, fileProblem } from '../../constants/rescuerPortal';
import DocumentPicker from '../../components/Common/DocumentPicker';
import { getPortalAdvert, getPortalCat, getPortalFileLinks, getPortalOptions, removePortalFile, savePortalCat, submitPortalCat, uploadPortalFile } from '../../services/RescuerPortalService';

// The form's answers as the page keeps them: a multi answer is a list.
function toFormValues(values) {
    return Object.fromEntries(PROFILE_FIELDS.map((field) => [field.key, field.input === 'multi' ? splitMulti(values[field.key]) : values[field.key]]));
}

// { key: message } for the answers that break a rule (an empty answer is fine in a draft).
function answerErrors(values) {
    const errors = {};

    for (const field of PROFILE_FIELDS) {
        if (field.showIf && !field.showIf(values)) continue;

        const problem = profileValueError(field, values[field.key]);

        if (problem) errors[field.key] = problem;
    }

    if (!String(values.name ?? '').trim()) errors.name = 'The cat needs a name.';

    return errors;
}

// Form B (docs/cat-form.md): the cat form of a Rescue Partner, one for each cat.
// The answers are written onto the cat when the partner presses "Save draft", so
// the partner can leave and come back. "Submit" confirms that they are accurate
// and tells Mia. The partner can change everything until IBKT starts working on
// the cat (status Intake).
function RescuerCatForm() {
    const { id } = useParams();
    const { formatDateString } = useDateFormat();
    // e.g. "Misty was started" after the Add Cat page.
    const startNotice = useLocation().state?.notice;

    const [cat, setCat] = useState(null);
    const [values, setValues] = useState({});
    const [options, setOptions] = useState({ breed: [], colour: [] });
    const [errors, setErrors] = useState({});
    const [loadError, setLoadError] = useState(null);
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState(null);
    const [error, setError] = useState(null);
    const [uploading, setUploading] = useState(null);
    const [fileError, setFileError] = useState({});
    const [confirmed, setConfirmed] = useState(false);
    const [confirmedBy, setConfirmedBy] = useState('');
    // The advert IBKT approved for this cat, to read: { live: null | { tagline, frontWindow, body, factsLine, availability } }.
    const [advert, setAdvert] = useState(null);

    const load = useCallback(async () => {
        const data = await getPortalCat(id);

        setCat(data);

        return data;
    }, [id]);

    useEffect(() => {
        let cancelled = false;

        Promise.all([getPortalCat(id), getPortalOptions()])
            .then(([data, lists]) => {
                if (cancelled) return;

                setCat(data);
                setValues(toFormValues(data.values));
                setOptions(lists);
                setConfirmedBy(data.confirmedBy ?? '');
            })
            .catch((err) => {
                console.error('Failed to load the cat form:', err);

                if (!cancelled) setLoadError(err.message || 'Failed to load the form.');
            });

        return () => {
            cancelled = true;
        };
    }, [id]);

    useEffect(() => {
        let cancelled = false;

        getPortalAdvert(id)
            .then((data) => !cancelled && setAdvert(data))
            .catch((err) => console.error('Failed to load the advert:', err));

        return () => {
            cancelled = true;
        };
    }, [id]);

    function setAnswer(key, value) {
        setValues((current) => ({ ...current, [key]: value }));
        setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
        setNotice(null);
    }

    // Saves the answers. Resolves to true when they are saved.
    async function saveDraft() {
        const found = answerErrors(values);

        setErrors(found);

        if (Object.keys(found).length > 0) {
            setError('Check the highlighted answers.');
            return false;
        }

        setError(null);

        try {
            await savePortalCat(id, values);
            await load();

            return true;
        } catch (err) {
            console.error('Failed to save the draft:', err);
            setError(err.message || 'Failed to save the draft.');

            return false;
        }
    }

    async function handleSaveDraft() {
        setSaving(true);
        setNotice(null);

        if (await saveDraft()) setNotice('Draft saved. You can leave and come back to finish it.');

        setSaving(false);
    }

    async function handleSubmit() {
        if (!confirmed) {
            setError('Tick that everything is accurate to submit.');
            return;
        }

        if (confirmedBy.trim().length < 2) {
            setError('Type your name to confirm.');
            return;
        }

        setSaving(true);
        setNotice(null);

        if (await saveDraft()) {
            try {
                await submitPortalCat(id, confirmedBy.trim());
                await load();
                setNotice(`Submitted. IBKT will review ${cat.name}. You can still change things until IBKT starts working on the cat.`);
            } catch (err) {
                console.error('Failed to submit the form:', err);
                setError(err.message || 'Failed to submit the form.');
            }
        }

        setSaving(false);
    }

    // A file is checked when it is chosen, then uploaded at once, one at a time.
    async function handleFiles(kind, fileList) {
        const chosen = Array.from(fileList);
        const rule = PORTAL_FILE_RULES[kind];
        const problem = chosen.map((file) => fileProblem(kind, file)).find(Boolean) ?? ((cat.files[kind]?.length ?? 0) + chosen.length > rule.max ? `You can add up to ${rule.max} in total.` : null);

        setFileError((current) => ({ ...current, [kind]: problem ?? undefined }));

        if (problem) return;

        const failed = [];

        for (const [index, file] of chosen.entries()) {
            setUploading(`Uploading ${file.name} (${index + 1} of ${chosen.length})...`);

            try {
                await uploadPortalFile(id, kind, file);
            } catch (err) {
                console.error(`Failed to upload ${file.name}:`, err);
                failed.push(file.name);
            }
        }

        setUploading(null);
        setFileError((current) => ({ ...current, [kind]: failed.length ? `These did not upload: ${failed.join(', ')}. Try again.` : undefined }));
        await load().catch(() => {});
    }

    // Removes a file the partner added, after the browser's own confirmation.
    async function handleRemove(kind, file) {
        if (!window.confirm(`Remove ${file.name}?`)) return;

        setUploading(`Removing ${file.name}...`);

        try {
            await removePortalFile(id, kind, file.assetId);
            setFileError((current) => ({ ...current, [kind]: undefined }));
        } catch (err) {
            console.error(`Failed to remove ${file.name}:`, err);
            setFileError((current) => ({ ...current, [kind]: err.message || `Could not remove ${file.name}.` }));
        }

        setUploading(null);
        await load().catch(() => {});
    }

    if (loadError) {
        return (
            <>
                <PageHeader title="Cat form" />
                <Alert severity="error">{loadError}</Alert>
            </>
        );
    }

    if (!cat) {
        return (
            <Stack sx={{ alignItems: 'center', py: 6 }}>
                <CircularProgress size={28} sx={{ color: 'text.secondary' }} />
            </Stack>
        );
    }

    const locked = !cat.editable;
    const busy = saving || uploading !== null;

    return (
        <>
            <PageHeader
                title={cat.name}
                subtitle={`${cat.catCode ? `Cat ID ${cat.catCode}. ` : ''}Fill in as much as you can and press "Save draft". You can come back and finish it.`}
                actions={
                    <Button component={RouterLink} to="/rescuer">
                        My Cats
                    </Button>
                }
            />

            <Stack spacing={2}>
                {startNotice && <Alert severity="success">{startNotice}</Alert>}

                {locked && <Alert severity="info">IBKT has started working on {cat.name}, so this form is closed. To change anything, contact IBKT.</Alert>}

                {cat.submittedAt && !locked && <Alert severity="success">You submitted this form on {formatDateString(cat.submittedAt)}. You can still change things until IBKT starts working on the cat.</Alert>}

                {!locked && (
                    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                        <AskFosterButton cat={cat} onSent={() => load().catch(() => {})} />
                        <FosterInvitationNote invitation={cat.invitation} />
                    </Stack>
                )}

                {cat.missing.length > 0 && !locked && (
                    <Alert severity="warning">
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            Still needed before {cat.name} can be listed
                        </Typography>
                        <Typography component="ul" variant="body2" sx={{ mt: 0.5, mb: 0, pl: 3 }}>
                            {cat.missing.map((item) => (
                                <li key={item}>{item}</li>
                            ))}
                        </Typography>
                    </Alert>
                )}

                <CatProfileFields values={values} onChange={setAnswer} errors={errors} options={options} disabled={locked || busy} />

                <SectionCard title="Photos, video and documents">
                    <Stack spacing={2}>
                        {Object.entries(PORTAL_FILE_RULES).filter(([kind]) => !DOCUMENT_KINDS.includes(kind)).map(([kind, rule]) => (
                            <Box key={kind}>
                                <Typography variant="subtitle2">{rule.label}</Typography>

                                {(cat.files[kind] ?? []).length > 0 && (
                                    <Stack spacing={0.25} sx={{ mt: 0.5, mb: 1 }}>
                                        {cat.files[kind].map((file) => (
                                            <Stack key={file.assetId} direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                                                <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                                                    {file.name}
                                                </Typography>
                                                {!locked && (
                                                    <IconButton size="small" aria-label={`Remove ${file.name}`} disabled={busy} onClick={() => handleRemove(kind, file)}>
                                                        <CloseIcon sx={{ fontSize: 14 }} />
                                                    </IconButton>
                                                )}
                                            </Stack>
                                        ))}
                                    </Stack>
                                )}

                                <Button component="label" variant="outlined" size="small" disabled={locked || busy} sx={{ mt: 0.5 }}>
                                    Add {rule.label.toLowerCase()}
                                    <input
                                        type="file"
                                        hidden
                                        multiple={rule.max > 1}
                                        accept={rule.accept}
                                        onChange={(event) => {
                                            handleFiles(kind, event.target.files);
                                            event.target.value = '';
                                        }}
                                    />
                                </Button>

                                <Typography variant="caption" color={fileError[kind] ? 'error' : 'text.secondary'} sx={{ ml: 1 }}>
                                    {fileError[kind] ?? `${(cat.files[kind] ?? []).length} added. Up to ${rule.max}, ${rule.maxBytes / (1024 * 1024)} MB each.`}
                                </Typography>

                                {kind === 'photos' && (
                                    <Typography variant="caption" display="block" color="text.secondary">
                                        At least 6 clear photos: face, full body, playing, relaxing.
                                    </Typography>
                                )}

                                {kind === 'videos' && (
                                    <Typography variant="caption" display="block" color="text.secondary">
                                        At least 3 videos, including one of about 15 seconds for social media. A video over 20 MB will not upload: on a phone, trim it to about 15 seconds first.
                                    </Typography>
                                )}
                            </Box>
                        ))}

                        <Box>
                            <Typography variant="subtitle2">Documents</Typography>

                            {DOCUMENT_KINDS.map((kind) => (cat.files[kind] ?? []).map((file) => (
                                <Stack key={file.assetId} direction="row" spacing={0.5} sx={{ alignItems: 'center', mt: 0.25 }}>
                                    <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                                        {PORTAL_FILE_RULES[kind].label}: {file.name}
                                    </Typography>
                                    {!locked && (
                                        <IconButton size="small" aria-label={`Remove ${file.name}`} disabled={busy} onClick={() => handleRemove(kind, file)}>
                                            <CloseIcon sx={{ fontSize: 14 }} />
                                        </IconButton>
                                    )}
                                </Stack>
                            )))}

                            <Box sx={{ mt: 1 }}>
                                <DocumentPicker disabled={locked || busy} onChoose={(kind, list) => handleFiles(kind, list)} />
                            </Box>

                            {DOCUMENT_KINDS.map((kind) => (
                                <Typography key={kind} variant="caption" display="block" color={fileError[kind] ? 'error' : 'text.secondary'} sx={{ mt: 0.5 }}>
                                    {fileError[kind] ?? `${PORTAL_FILE_RULES[kind].label}: ${(cat.files[kind] ?? []).length} added (up to ${PORTAL_FILE_RULES[kind].max}, ${PORTAL_FILE_RULES[kind].maxBytes / (1024 * 1024)} MB each)`}
                                </Typography>
                            ))}
                        </Box>

                        {uploading && <Alert severity="info">{uploading}</Alert>}
                    </Stack>
                </SectionCard>

                {advert?.live && (
                    <SectionCard title={`${cat.name}'s advert`}>
                        <Stack spacing={1.5}>
                            <Typography variant="body2" color="text.secondary">
                                This is the advert IBKT approved. You cannot change it here. If anything about {cat.name} is wrong, tell IBKT at {PORTAL_CONTACT_EMAIL}.
                            </Typography>
                            <Typography variant="h6" component="h3">
                                {advert.live.tagline}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                {advert.live.availability}. {advert.live.factsLine}
                            </Typography>
                            <Typography sx={{ whiteSpace: 'pre-wrap' }}>{advert.live.frontWindow}</Typography>
                            <Typography sx={{ whiteSpace: 'pre-wrap' }}>{advert.live.body}</Typography>
                        </Stack>
                    </SectionCard>
                )}

                <SectionCard title="What you have added">
                    {/* Loaded again when a file is added or removed. */}
                    <SubmittedFiles load={() => getPortalFileLinks(id)} reloadKey={Object.values(cat.files).reduce((total, files) => total + files.length, 0)} />
                </SectionCard>

                {!locked && (
                    <SectionCard title="Confirmation">
                        <Stack spacing={1.5}>
                            <FormControlLabel
                                control={<Checkbox checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} disabled={busy} />}
                                label="Everything here is accurate and honest to the best of my knowledge."
                            />

                            <TextField size="small" label="Your name" value={confirmedBy} disabled={busy} onChange={(event) => setConfirmedBy(event.target.value)} sx={{ maxWidth: 360 }} />

                            <Typography variant="body2" color="text.secondary">
                                What happens next: Oriel checks the cat against IBKT's listing rule. Anything missing is chased from you. Once it is complete, IBKT writes the advert and Mia approves it.
                            </Typography>
                        </Stack>
                    </SectionCard>
                )}

                {error && <Alert severity="error">{error}</Alert>}
                {notice && <Alert severity="success">{notice}</Alert>}

                {!locked && (
                    <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                        <Button onClick={handleSaveDraft} disabled={busy}>
                            {saving ? 'Saving...' : 'Save draft'}
                        </Button>

                        <Button variant="contained" onClick={handleSubmit} disabled={busy}>
                            Submit
                        </Button>
                    </Stack>
                )}
            </Stack>
        </>
    );
}

export default RescuerCatForm;
