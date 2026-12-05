import { useEffect, useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Step from '@mui/material/Step';
import StepLabel from '@mui/material/StepLabel';
import Stepper from '@mui/material/Stepper';
import Typography from '@mui/material/Typography';

import AuthLayout from '../../layouts/AuthLayout/AuthLayout';
import PreAdoptionQuestion from '../../components/ActiveApplications/AddApplicationDialog/PreAdoptionQuestion';
import { RESCUER_PAGES, rescuerAnswersErrors } from '../../constants/forms/rescuerApplicationForm';
import { submitRescuerApplication } from '../../services/RescuerApplicationService';
import { getSignup, saveSignupDraft } from '../../services/RescuerAgreementService';
import { phoneFromText } from '../../utils/phone';

function initialAnswers() {
    return { phone: { country: 'GB', number: '' } };
}

// Only the errors of the questions on `page`.
function pageErrorsOf(page, answers) {
    const all = rescuerAnswersErrors(answers);

    return Object.fromEntries(page.questions.filter((question) => all[question.key]).map((question) => [question.key, all[question.key]]));
}

function firstPageWithError(errors) {
    return RESCUER_PAGES.findIndex((page) => page.questions.some((question) => errors[question.key]));
}

// The public "Become a Rescue Partner" form (docs/rescuer-onboarding.md). No
// sign-in, but it opens only from the link (/become-a-rescuer/:code) that the
// partner gets after signing the Rescue Partner Agreement
// (docs/rescuer-agreement.md). The email comes from the agreement and cannot
// be changed, and the name and phone come from the Wix form. There is no
// password: Mia reviews the form and approves it, and the partner then
// creates their login from the approval email. The hidden "website" field is
// the bot trap the server checks.
function BecomeRescuer() {
    const { code } = useParams();
    // 'loading' | 'open' | 'gone': whether the sign-up link opens the form.
    const [linkState, setLinkState] = useState(code ? 'loading' : 'gone');
    const [linkError, setLinkError] = useState(code ? null : 'You need the sign-up link from your email to apply. If you do not have one, contact IBKT.');
    const [answers, setAnswers] = useState(initialAnswers);
    const [errors, setErrors] = useState({});
    const [step, setStep] = useState(0);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const [done, setDone] = useState(false);
    const [website, setWebsite] = useState('');
    const [savingDraft, setSavingDraft] = useState(false);
    const [draftNote, setDraftNote] = useState(null);

    const page = RESCUER_PAGES[step];
    const lastStep = step === RESCUER_PAGES.length - 1;

    useEffect(() => {
        if (!code) return undefined;

        let cancelled = false;

        getSignup(code)
            .then((person) => {
                if (cancelled) return;

                // What the person saved with "Save draft" comes back; the email always
                // comes from the agreement, and the phone from the Wix form when the
                // draft has none.
                const draft = person.draft ?? {};
                const wixPhone = person.phone ? phoneFromText(person.phone) : null;

                setAnswers((current) => ({
                    ...current,
                    ...draft,
                    firstName: draft.firstName || person.firstName || '',
                    lastName: draft.lastName || person.lastName || '',
                    email: person.email,
                    phone: draft.phone?.number ? draft.phone : (wixPhone ?? current.phone),
                }));
                if (person.draft) setDraftNote('Your saved draft is back. Carry on where you left off.');
                setLinkState('open');
            })
            .catch((err) => {
                console.error('Failed to open the sign-up link:', err);

                if (cancelled) return;

                setLinkError(err.message);
                setLinkState('gone');
            });

        return () => {
            cancelled = true;
        };
    }, [code]);

    function setAnswer(key, value) {
        setAnswers((current) => ({ ...current, [key]: value }));
        setDraftNote(null);
        setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current));
    }

    function goTo(nextStep) {
        setStep(nextStep);
        window.scrollTo({ top: 0 });
    }

    function handleNext() {
        const pageErrors = pageErrorsOf(page, answers);

        setErrors(pageErrors);

        if (Object.keys(pageErrors).length === 0) goTo(step + 1);
    }

    // Keeps the answers so far on the server, for the same link.
    async function handleSaveDraft() {
        setSavingDraft(true);
        setError(null);
        setDraftNote(null);

        try {
            await saveSignupDraft(code, answers);
            setDraftNote('Draft saved. You can close this page and come back with the link in your email.');
        } catch (err) {
            setError(err.message || 'Failed to save the draft. Please try again.');
        } finally {
            setSavingDraft(false);
        }
    }

    async function handleSubmit() {
        const allErrors = rescuerAnswersErrors(answers);

        if (Object.keys(allErrors).length > 0) {
            setErrors(allErrors);
            goTo(firstPageWithError(allErrors));
            return;
        }

        setSaving(true);
        setError(null);

        try {
            await submitRescuerApplication(answers, website, code);
            setDone(true);
        } catch (err) {
            if (err.fields) {
                setErrors(err.fields);
                goTo(Math.max(firstPageWithError(err.fields), 0));
            }

            setError(err.message || 'Something went wrong. Please try again.');
        } finally {
            setSaving(false);
        }
    }

    if (done) {
        return (
            <AuthLayout title="Thank You" width={520} brand="ibkt">
                <Alert severity="success" sx={{ mb: 3 }}>
                    Thank you. We have received your agreement and your form. Mia will review them and be in touch by email.
                </Alert>
            </AuthLayout>
        );
    }

    if (linkState === 'loading') {
        return (
            <AuthLayout title="Become a Rescue Partner" width={520} brand="ibkt">
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                    <CircularProgress />
                </Box>
            </AuthLayout>
        );
    }

    if (linkState === 'gone') {
        return (
            <AuthLayout title="Become a Rescue Partner" width={520} brand="ibkt">
                <Alert severity="warning">{linkError}</Alert>
            </AuthLayout>
        );
    }

    return (
        <AuthLayout title="Become a Rescue Partner" width={720} brand="ibkt">
            <Stepper activeStep={step} alternativeLabel sx={{ mb: 3 }}>
                {RESCUER_PAGES.map((item) => (
                    <Step key={item.title}>
                        <StepLabel>{item.title}</StepLabel>
                    </Step>
                ))}
            </Stepper>

            <Stack spacing={3}>
                {page.questions.map((question) => (
                    <div key={question.key} id={`pre-adoption-${question.key}`}>
                        <PreAdoptionQuestion
                            question={question}
                            value={answers[question.key]}
                            onChange={(value) => setAnswer(question.key, value)}
                            error={errors[question.key]}
                            disabled={saving || savingDraft || question.key === 'email'}
                        />
                    </div>
                ))}

                {/* Bot trap: invisible and unreachable for people, filled in by bots. */}
                <Box aria-hidden sx={{ position: 'absolute', left: '-10000px', height: 0, overflow: 'hidden' }}>
                    <label>
                        Website
                        <input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} />
                    </label>
                </Box>

                {Object.values(errors).some(Boolean) && <Alert severity="error">Please check the highlighted answers.</Alert>}

                {error && <Alert severity="error">{error}</Alert>}

                {draftNote && <Alert severity="success">{draftNote}</Alert>}

                <Stack direction="row" spacing={1} justifyContent="flex-end">
                    <Button onClick={handleSaveDraft} disabled={saving || savingDraft} sx={{ mr: 'auto' }}>
                        {savingDraft ? 'Saving...' : 'Save draft'}
                    </Button>

                    {step > 0 && (
                        <Button onClick={() => goTo(step - 1)} disabled={saving}>
                            Back
                        </Button>
                    )}

                    {lastStep ? (
                        <Button variant="contained" onClick={handleSubmit} disabled={saving}>
                            {saving ? 'Sending...' : 'Submit'}
                        </Button>
                    ) : (
                        <Button variant="contained" onClick={handleNext}>
                            Next
                        </Button>
                    )}
                </Stack>

                <Typography textAlign="center" variant="body2">
                    Already a Rescue Partner?{' '}
                    <Link component={RouterLink} to="/rescuer/login" sx={{ color: 'info.main' }}>
                        Sign in
                    </Link>
                </Typography>
            </Stack>
        </AuthLayout>
    );
}

export default BecomeRescuer;
