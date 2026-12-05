import { useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material';

import { inviteFosterToCatForm } from '../../services/CatFormService';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// What the result of the send means for the partner who pressed Send.
function outcomeOf(email) {
    switch (email.status) {
        case 'sent':
            return { severity: 'success', text: 'The email was sent to the foster, and you have a copy. The link works for 3 days.' };
        case 'skipped':
            return { severity: 'warning', text: 'The link was made but the email was not sent, because the email service is not set up on this server. Contact IBKT.' };
        default:
            return { severity: 'error', text: `The email could not be sent${email.error ? `: ${email.error}` : '.'} Try again, or contact IBKT.` };
    }
}

// "Ask the foster to fill in the profile": on each cat of the Rescue Partner. It
// asks for the foster's name and email and emails the foster a link to that cat's
// form (one shared draft, never a new cat). `onSent` lets the page load again.
function AskFosterButton({ cat, size = 'small', variant = 'outlined', onSent }) {
    const [open, setOpen] = useState(false);
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [email, setEmail] = useState('');
    const [sending, setSending] = useState(false);
    const [error, setError] = useState(null);
    const [outcome, setOutcome] = useState(null);

    function close() {
        if (sending) return;

        setOpen(false);
        setError(null);
        setOutcome(null);
    }

    async function handleSend() {
        if (!firstName.trim() || !lastName.trim()) {
            setError("Enter the foster's first name and surname.");
            return;
        }

        if (!EMAIL_PATTERN.test(email.trim())) {
            setError("Enter the foster's email address.");
            return;
        }

        setSending(true);
        setError(null);

        try {
            const result = await inviteFosterToCatForm(cat.id, { firstName: firstName.trim(), lastName: lastName.trim(), email: email.trim() });

            setOutcome(outcomeOf(result.email));
            onSent?.();
        } catch (err) {
            console.error('Failed to ask the foster:', err);
            setError(err.message || 'Failed to send the invitation.');
        } finally {
            setSending(false);
        }
    }

    return (
        <>
            <Button size={size} variant={variant} onClick={() => setOpen(true)}>
                {cat.invitation ? 'Ask the foster again' : 'Ask the foster to fill in the profile'}
            </Button>

            <Dialog open={open} onClose={close} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ fontSize: '1.1rem' }}>Ask the foster to tell us about {cat.name}</DialogTitle>

                <DialogContent dividers>
                    {outcome ? (
                        <Alert severity={outcome.severity}>{outcome.text}</Alert>
                    ) : (
                        <Stack spacing={2}>
                            <Typography variant="body2">
                                We email the foster a link to {cat.name}'s form. They need no account. Whatever they fill in is saved on the same form you see, and you check it and press Submit.
                            </Typography>

                            <TextField fullWidth required label="Foster's first name" value={firstName} disabled={sending} onChange={(event) => setFirstName(event.target.value)} />
                            <TextField fullWidth required label="Foster's surname" value={lastName} disabled={sending} onChange={(event) => setLastName(event.target.value)} />
                            <TextField fullWidth required type="email" label="Foster's email" value={email} disabled={sending} onChange={(event) => setEmail(event.target.value)} />

                            {error && <Alert severity="error">{error}</Alert>}
                        </Stack>
                    )}
                </DialogContent>

                <DialogActions>
                    <Button onClick={close} disabled={sending}>
                        {outcome ? 'Close' : 'Cancel'}
                    </Button>

                    {!outcome && (
                        <Button variant="contained" onClick={handleSend} disabled={sending}>
                            {sending ? 'Sending...' : 'Send the email'}
                        </Button>
                    )}
                </DialogActions>
            </Dialog>
        </>
    );
}

export default AskFosterButton;
