import { useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Stack, TextField, Typography } from '@mui/material';
import { useParams } from 'react-router-dom';

import IbktMark from '../../components/Brand/IbktMark';
import BrandFooter from '../../components/Brand/BrandFooter';
import SectionCard from '../../components/Common/SectionCard';
import CatProfileFields from '../../components/CatForm/CatProfileFields';
import PhoneField from '../../components/Account/PhoneField';
import { PROFILE_FIELDS, profileValueError, splitMulti } from '../../constants/catProfile';
import { PORTAL_FILE_RULES, DOCUMENT_KINDS, fileProblem } from '../../constants/rescuerPortal';
import DocumentPicker from '../../components/Common/DocumentPicker';
import { getFosterForm, saveFosterForm, uploadFosterFile } from '../../services/CatFormService';
import { phoneFromText } from '../../utils/phone';

// What a foster never sees or sets: the cat's name and microchip number.
const HIDDEN = ['name', 'microchipNumber'];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Frame({ children }) {
    return (
        <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
            <Box component="main" sx={{ flex: 1, width: '100%', maxWidth: 760, mx: 'auto', px: 2.5, py: 4 }}>
                <Stack spacing={3} sx={{ alignItems: 'center' }}>
                    <IbktMark height={140} />

                    {children}
                </Stack>
            </Box>

            <BrandFooter showOriel={false} />
        </Box>
    );
}

function toFormValues(values) {
    return Object.fromEntries(PROFILE_FIELDS.filter((field) => !HIDDEN.includes(field.key)).map((field) => [field.key, field.input === 'multi' ? splitMulti(values[field.key]) : values[field.key]]));
}

function answerErrors(values) {
    const errors = {};

    for (const field of PROFILE_FIELDS) {
        if (HIDDEN.includes(field.key) || (field.showIf && !field.showIf(values))) continue;

        const problem = profileValueError(field, values[field.key]);

        if (problem) errors[field.key] = problem;
    }

    return errors;
}

// The cat form for a foster (docs/cat-form.md, brief 2.1a), opened from the link in
// the email at /cat-form/:code. No account. It shows the IBKT logo and never
// mentions Oriel. The foster's name and email come from the invitation (they can
// correct them) and the page asks for their phone number, then the cat's details.
// "Save" writes the answers onto the cat's form that the Rescue Partner sees; only
// the partner submits.
function FosterCatForm() {
    const { code } = useParams();
    const [data, setData] = useState(null);
    const [gone, setGone] = useState(null);
    const [values, setValues] = useState({});
    const [foster, setFoster] = useState({ firstName: '', lastName: '', email: '', phone: { country: 'GB', number: '' } });
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState(null);
    const [error, setError] = useState(null);
    const [uploading, setUploading] = useState(null);
    const [fileError, setFileError] = useState({});

    useEffect(() => {
        let cancelled = false;

        getFosterForm(code)
            .then((form) => {
                if (cancelled) return;

                setData(form);
                setValues(toFormValues(form.values));
                setFoster({ firstName: form.foster.firstName, lastName: form.foster.lastName, email: form.foster.email, phone: form.foster.phone ? phoneFromText(form.foster.phone) : { country: 'GB', number: '' } });
            })
            .catch((err) => {
                console.error('Failed to open the cat form:', err);

                if (!cancelled) setGone(err.message || 'This link does not work.');
            });

        return () => {
            cancelled = true;
        };
    }, [code]);

    function setAnswer(key, value) {
        setValues((current) => ({ ...current, [key]: value }));
        setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
        setNotice(null);
    }

    async function handleSave() {
        const found = answerErrors(values);

        setErrors(found);

        if (!foster.firstName.trim() || !foster.lastName.trim()) {
            setError('Enter your first name and surname.');
            return;
        }

        if (!EMAIL_PATTERN.test(foster.email.trim())) {
            setError('Enter your email address.');
            return;
        }

        if (Object.keys(found).length > 0) {
            setError('Check the highlighted answers.');
            return;
        }

        setSaving(true);
        setError(null);
        setNotice(null);

        try {
            const result = await saveFosterForm(code, { ...foster, firstName: foster.firstName.trim(), lastName: foster.lastName.trim(), email: foster.email.trim() }, values);

            setData((current) => ({ ...current, missing: result.missing }));
            setNotice(`Saved. Thank you! ${data.partnerFirstName} will be told. You can come back to this page with the same link until it runs out.`);
        } catch (err) {
            console.error('Failed to save the cat form:', err);
            setError(err.message || 'Failed to save. Please try again.');
        } finally {
            setSaving(false);
        }
    }

    // A file is checked when it is chosen, then uploaded at once, one at a time.
    async function handleFiles(kind, fileList) {
        const chosen = Array.from(fileList);
        const rule = PORTAL_FILE_RULES[kind];
        const problem = chosen.map((file) => fileProblem(kind, file)).find(Boolean) ?? ((data.files[kind]?.length ?? 0) + chosen.length > rule.max ? `You can add up to ${rule.max} in total.` : null);

        setFileError((current) => ({ ...current, [kind]: problem ?? undefined }));

        if (problem) return;

        const failed = [];

        for (const [index, file] of chosen.entries()) {
            setUploading(`Uploading ${file.name} (${index + 1} of ${chosen.length})...`);

            try {
                await uploadFosterFile(code, kind, file);
            } catch (err) {
                console.error(`Failed to upload ${file.name}:`, err);
                failed.push(file.name);
            }
        }

        setUploading(null);
        setFileError((current) => ({ ...current, [kind]: failed.length ? `These did not upload: ${failed.join(', ')}. Try again.` : undefined }));

        try {
            const refreshed = await getFosterForm(code);

            setData((current) => ({ ...current, files: refreshed.files, missing: refreshed.missing }));
        } catch (err) {
            console.error('Failed to reload the files:', err);
        }
    }

    if (gone) {
        return (
            <Frame>
                <Typography variant="h2" component="h1" sx={{ textAlign: 'center', fontSize: { xs: '2rem', sm: '2.5rem' } }}>
                    Tell us about your foster cat
                </Typography>
                <Alert severity="warning" sx={{ width: '100%' }}>
                    {gone}
                </Alert>
            </Frame>
        );
    }

    if (!data) {
        return (
            <Frame>
                <CircularProgress sx={{ color: 'text.secondary' }} />
            </Frame>
        );
    }

    const locked = Boolean(data.submitted);
    const busy = saving || uploading !== null || locked;

    return (
        <Frame>
            <Typography variant="h2" component="h1" sx={{ textAlign: 'center', fontSize: { xs: '2rem', sm: '2.5rem' } }}>
                Tell us about {data.catName}
            </Typography>

            <Typography sx={{ textAlign: 'center', fontSize: '1.0625rem', lineHeight: 1.6 }}>
                {data.partnerFirstName} asked if you could help us get to know {data.catName}. Fill in what you know and press "Save". You can leave and come back with the same link, and {data.partnerFirstName} sees what you save. You do not need an account.
            </Typography>

            <Stack spacing={2} sx={{ width: '100%' }}>
                {locked && <Alert severity="success">{data.partnerFirstName} has sent this profile to IBKT, so it can no longer be changed here. Thank you for your help!</Alert>}

                {data.missing.length > 0 && !locked && (
                    <Alert severity="info">
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                            Still needed before {data.catName} can be listed
                        </Typography>
                        <Typography component="ul" variant="body2" sx={{ mt: 0.5, mb: 0, pl: 3 }}>
                            {data.missing.map((item) => (
                                <li key={item}>{item}</li>
                            ))}
                        </Typography>
                    </Alert>
                )}

                <SectionCard title="About you">
                    <Stack spacing={1.5}>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                            <TextField fullWidth required size="small" label="First name" value={foster.firstName} disabled={busy} onChange={(event) => setFoster((current) => ({ ...current, firstName: event.target.value }))} />
                            <TextField fullWidth required size="small" label="Surname" value={foster.lastName} disabled={busy} onChange={(event) => setFoster((current) => ({ ...current, lastName: event.target.value }))} />
                        </Stack>
                        <TextField fullWidth required size="small" type="email" label="Email" value={foster.email} disabled={busy} onChange={(event) => setFoster((current) => ({ ...current, email: event.target.value }))} />
                        <PhoneField value={foster.phone} disabled={busy} onChange={(phone) => setFoster((current) => ({ ...current, phone }))} />
                    </Stack>
                </SectionCard>

                <CatProfileFields values={values} onChange={setAnswer} errors={errors} options={data.options} disabled={busy} omitKeys={HIDDEN} />

                <SectionCard title="Photos, video and documents">
                    <Stack spacing={2}>
                        {Object.entries(PORTAL_FILE_RULES).filter(([kind]) => !DOCUMENT_KINDS.includes(kind)).map(([kind, rule]) => (
                            <Box key={kind}>
                                <Typography variant="subtitle2">{rule.label}</Typography>

                                {(data.files[kind] ?? []).length > 0 && (
                                    <Typography component="ul" variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 1, pl: 3 }}>
                                        {data.files[kind].map((file, index) => (
                                            <li key={`${file.name}-${index}`}>{file.name}</li>
                                        ))}
                                    </Typography>
                                )}

                                <Button component="label" variant="outlined" size="small" disabled={busy} sx={{ mt: 0.5 }}>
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
                                    {fileError[kind] ?? `${(data.files[kind] ?? []).length} added. Up to ${rule.max}, ${rule.maxBytes / (1024 * 1024)} MB each.`}
                                </Typography>

                                {kind === 'photos' && (
                                    <Typography variant="caption" display="block" color="text.secondary">
                                        At least 6 clear photos: face, full body, playing, relaxing.
                                    </Typography>
                                )}

                                {kind === 'videos' && (
                                    <Typography variant="caption" display="block" color="text.secondary">
                                        At least 3 videos, including one of about 15 seconds. A video over 20 MB will not upload: on a phone, trim it to about 15 seconds first.
                                    </Typography>
                                )}
                            </Box>
                        ))}

                        <Box>
                            <Typography variant="subtitle2">Documents</Typography>

                            {DOCUMENT_KINDS.map((kind) => (data.files[kind] ?? []).length > 0 && (
                                <Typography key={kind} component="ul" variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 1, pl: 3 }}>
                                    {data.files[kind].map((file, index) => (
                                        <li key={`${file.name}-${index}`}>{PORTAL_FILE_RULES[kind].label}: {file.name}</li>
                                    ))}
                                </Typography>
                            ))}

                            <DocumentPicker disabled={busy} onChoose={(kind, list) => handleFiles(kind, list)} />

                            {DOCUMENT_KINDS.filter((kind) => fileError[kind]).map((kind) => (
                                <Typography key={kind} variant="caption" display="block" color="error">
                                    {fileError[kind]}
                                </Typography>
                            ))}
                        </Box>

                        {uploading && <Alert severity="info">{uploading}</Alert>}
                    </Stack>
                </SectionCard>

                {error && <Alert severity="error">{error}</Alert>}
                {notice && <Alert severity="success">{notice}</Alert>}

                {!locked && (
                    <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
                        <Button variant="contained" size="large" onClick={handleSave} disabled={busy}>
                            {saving ? 'Saving...' : 'Save'}
                        </Button>
                    </Stack>
                )}
            </Stack>
        </Frame>
    );
}

export default FosterCatForm;
