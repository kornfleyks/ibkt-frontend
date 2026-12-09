import { useEffect, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Typography,
} from '@mui/material';
import FilterChips from '../Common/FilterChips';
import StatusTag from '../Common/StatusTag';
import { approveWixRequest, declineWixRequest, getDeclinePreview, inviteExistingRescuer, resendSignupLink } from '../../services/RescuerAgreementService';
import useAuth from '../../hooks/useAuth';
import useDateFormat from '../../hooks/useDateFormat';
import { visibleScrollbarSx } from '../../utils/scrollbarSx';

// The tag of each stage of a Rescue Partner (docs/rescuer-agreement.md), in the
// order of the journey: Applied, Agreement sent, Signed, Approved, Active.
const STAGE = {
    applied: { label: 'Applied', tone: 'butter' },
    sent: { label: 'Agreement sent', tone: 'lavender' },
    expired: { label: 'Link expired', tone: 'peach' },
    signed: { label: 'Signed', tone: 'sage' },
    approved: { label: 'Approved', tone: 'sage' },
    active: { label: 'Active', tone: 'sage' },
    declined: { label: 'Declined', tone: 'peach' },
};

// The button of each agreement status. Only Mia (a Super Admin) sends the
// agreement; any Admin can send a new link to the form.
const BUTTON = {
    none: 'Send agreement',
    sent: 'Resend agreement',
    expired: 'Resend agreement',
    signed: 'Resend form link',
};

// The filters above the list: the stages each one shows.
const FILTERS = [
    { label: 'All', stages: null },
    { label: 'Applied', stages: ['applied'] },
    { label: 'Agreement sent', stages: ['sent', 'expired'] },
    { label: 'Signed', stages: ['signed'] },
    { label: 'Approved', stages: ['approved'] },
    { label: 'Active', stages: ['active'] },
    { label: 'Declined', stages: ['declined'] },
];

const inFilter = (request, item) => !item.stages || item.stages.includes(request.stage);

function sendResult(result, email) {
    return result.email?.status === 'sent'
        ? `The email was sent to ${email}.`
        : `The link was made but the email was not sent${result.email?.error ? ` (${result.email.error})` : ''}.`;
}

function describeAction(request) {
    return request.agreement.status === 'signed'
        ? `This emails ${request.email} a new link to the Rescue Partner form.`
        : `This emails ${request.email} a link to read and sign the Rescue Partner Agreement. A link sent earlier stops working.`;
}

// What happens next for a request, as two lines: the main one and a quieter one
// (the "Next step" column of the mock-up).
function nextStep(request, formatDate) {
    const { agreement } = request;
    const day = (date) => (date ? formatDate(date) : null);

    switch (request.stage) {
        case 'applied':
            return {
                main: "Waiting for Mia's decision",
                sub: request.invited ? `Invited ${day(request.receivedAt)}` : request.packEmailStatus === 'sent' ? `Pack sent ${day(request.packEmailSentAt)}` : `Applied ${day(request.receivedAt)}`,
            };
        case 'sent':
            return {
                main: `Agreement sent${day(agreement.emailAt) ? ` ${day(agreement.emailAt)}` : ''}, not signed yet`,
                sub: `The link works until ${day(agreement.expiresAt)}`,
            };
        case 'expired':
            return { main: `The agreement link expired ${day(agreement.expiresAt)}`, sub: 'Send the agreement again' };
        case 'signed':
            return {
                main: `Signed ${day(agreement.signedAt)}`,
                sub: agreement.status === 'signedUp' ? 'Form received. Approve it on the Applications tab' : 'Waiting for the Rescue Partner form',
            };
        case 'approved':
            return { main: 'Approved', sub: 'Waiting for them to create their login' };
        case 'active':
            return { main: 'Approved', sub: 'Has signed in' };
        case 'declined':
            return { main: `Declined${request.declinedByName ? ` by ${request.declinedByName}` : ''}`, sub: request.declinedAt ? day(new Date(request.declinedAt)) : null };
        default:
            return { main: '', sub: null };
    }
}

// The email a decline sends, shown before it is sent. The server builds it with the same function that sends it.
function DeclinePreview({ requestId }) {
    const [preview, setPreview] = useState(null);
    const [failed, setFailed] = useState(null);

    useEffect(() => {
        let cancelled = false;

        getDeclinePreview(requestId)
            .then((data) => !cancelled && setPreview(data))
            .catch((err) => !cancelled && setFailed(err.message || 'The email could not be loaded.'));

        return () => {
            cancelled = true;
        };
    }, [requestId]);

    if (failed) return <Alert severity="warning">{failed}</Alert>;

    if (!preview) return <CircularProgress size={22} sx={{ color: 'text.secondary' }} />;

    return (
        <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1, overflow: 'hidden' }}>
            <Typography variant="body2" sx={{ px: 1.5, py: 1, bgcolor: 'action.hover' }}>
                <strong>To:</strong> {preview.to}
                <br />
                <strong>Subject:</strong> {preview.subject}
            </Typography>
            {/* sandbox: the email is shown, never run. */}
            <Box component="iframe" title="Decline email preview" sandbox="" srcDoc={preview.html} sx={{ width: '100%', height: 360, border: 0, display: 'block' }} />
        </Box>
    );
}

// The Wix requests tab of the Rescuers page, shown as the Rescue Partners list
// of the Oriel mock-ups: the people who filled in the Rescue Partner form on the Wix
// site, and existing partners invited from here. After the call, Mia (a Super
// Admin) approves or declines a request here: an approved person gets the link
// to sign the Rescue Partner Agreement, then fills in the form, and Mia approves
// it on the Applications tab. `requests` is loaded by the page, which also needs
// the count; `onChanged` loads it again.
function WixRescuerRequests({ requests, loading, error, setNotice, onChanged }) {
    const { formatDate } = useDateFormat();
    const { isSuperAdmin } = useAuth();
    const [filter, setFilter] = useState('All');
    const [confirming, setConfirming] = useState(null);
    const [declining, setDeclining] = useState(null);
    const [inviting, setInviting] = useState(false);
    const [invitation, setInvitation] = useState({ firstName: '', lastName: '', email: '' });
    const [saving, setSaving] = useState(false);
    const [dialogError, setDialogError] = useState(null);

    const shown = requests.filter((request) => inFilter(request, FILTERS.find((item) => item.label === filter)));

    async function run(action, onDone) {
        setSaving(true);
        setDialogError(null);

        try {
            onDone(await action());
            onChanged();
        } catch (err) {
            console.error('Failed to save:', err);
            setDialogError(err.message || 'Failed to save.');
        } finally {
            setSaving(false);
        }
    }

    function handleConfirm() {
        const request = confirming;

        run(
            () => (request.agreement.status === 'signed' ? resendSignupLink(request.id) : approveWixRequest(request.id)),
            (result) => {
                setNotice(sendResult(result, request.email));
                setConfirming(null);
            },
        );
    }

    function handleDecline() {
        const request = declining;

        run(
            () => declineWixRequest(request.id),
            (result) => {
                setNotice(result.email?.status === 'sent' ? `The request is declined and ${request.email} was emailed.` : `The request is declined, but the email was not sent${result.email?.error ? ` (${result.email.error})` : ''}.`);
                setDeclining(null);
            },
        );
    }

    function handleInvite() {
        const person = invitation;

        run(
            () => inviteExistingRescuer(person),
            (result) => {
                setNotice(sendResult(result, person.email));
                setInviting(false);
                setInvitation({ firstName: '', lastName: '', email: '' });
            },
        );
    }

    return (
        <Stack spacing={2.5}>
            <Stack direction="row" spacing={2} sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 1 }}>
                <Typography color="text.secondary">Applied → Agreement sent → Signed → Approved → Active.</Typography>

                {isSuperAdmin && (
                    <Button
                        size="small"
                        variant="outlined"
                        onClick={() => {
                            setDialogError(null);
                            setInviting(true);
                        }}
                    >
                        Invite existing Rescue Partner
                    </Button>
                )}
            </Stack>

            {error && <Alert severity="error">{error}</Alert>}

            <FilterChips
                options={FILTERS.map((item) => ({ value: item.label, label: item.label, count: requests.filter((request) => inFilter(request, item)).length }))}
                value={filter}
                onChange={setFilter}
            />

            {loading ? (
                <Stack sx={{ alignItems: 'center', py: 4 }}>
                    <CircularProgress size={28} sx={{ color: 'text.secondary' }} />
                </Stack>
            ) : shown.length === 0 ? (
                <Typography color="text.secondary" sx={{ py: 2 }}>
                    {requests.length === 0 ? 'No requests from Wix yet.' : 'No requests with this status.'}
                </Typography>
            ) : (
                <TableContainer sx={{ overflowX: 'auto', border: 1, borderColor: 'divider', borderRadius: 4, ...visibleScrollbarSx }}>
                    <Table>
                        <TableHead>
                            <TableRow>
                                {/* The name stays visible on a phone while the rest scrolls sideways. */}
                                <TableCell sx={{ position: 'sticky', left: 0, zIndex: 1, bgcolor: 'background.paper' }}>Rescue partner</TableCell>
                                <TableCell>Status</TableCell>
                                <TableCell>Cats</TableCell>
                                <TableCell>Next step</TableCell>
                                <TableCell align="right">Action</TableCell>
                            </TableRow>
                        </TableHead>

                        <TableBody>
                            {shown.map((request) => {
                                const { agreement } = request;
                                const name = request.fullName || [request.firstName, request.lastName].filter(Boolean).join(' ') || 'N/A';
                                const status = STAGE[request.stage] ?? STAGE.applied;
                                const next = nextStep(request, formatDate);
                                const canSendAgreement = agreement.status === 'signed' || isSuperAdmin;
                                const open = request.stage === 'applied' || request.stage === 'sent' || request.stage === 'expired' || (request.stage === 'signed' && agreement.status === 'signed');
                                const rowColor = (theme) => (request.stage === 'applied' ? (theme.palette.mode === 'dark' ? 'rgba(240, 132, 130, 0.12)' : '#FBEDEC') : theme.palette.background.paper);

                                return (
                                    <TableRow key={request.id} sx={{ bgcolor: rowColor }}>
                                        <TableCell sx={{ minWidth: 180, position: 'sticky', left: 0, zIndex: 1, bgcolor: rowColor }}>
                                            <Typography sx={{ fontWeight: 800 }}>{name}</Typography>
                                            {request.email && (
                                                <Typography variant="body2" color="text.secondary">
                                                    {request.email}
                                                </Typography>
                                            )}
                                            {request.phone && (
                                                <Typography variant="body2" color="text.secondary">
                                                    {request.phone}
                                                </Typography>
                                            )}
                                            {request.rescueLocation && (
                                                <Typography variant="body2" color="text.secondary">
                                                    {request.rescueLocation}
                                                </Typography>
                                            )}
                                        </TableCell>

                                        <TableCell>
                                            <StatusTag label={status.label} tone={status.tone} />
                                        </TableCell>

                                        <TableCell>{request.catsToRehome ?? 'N/A'}</TableCell>

                                        <TableCell sx={{ minWidth: 240 }}>
                                            <Typography sx={{ fontWeight: 700 }}>{next.main}</Typography>
                                            {next.sub && (
                                                <Typography variant="body2" color="text.secondary">
                                                    {next.sub}
                                                </Typography>
                                            )}
                                            {agreement.emailStatus && agreement.emailStatus !== 'sent' && (
                                                <Typography variant="body2" color="error">
                                                    Email {agreement.emailStatus}
                                                    {agreement.emailError ? `: ${agreement.emailError}` : ''}
                                                </Typography>
                                            )}
                                            {request.declineEmailStatus && request.declineEmailStatus !== 'sent' && (
                                                <Typography variant="body2" color="error">
                                                    Decline email {request.declineEmailStatus}
                                                    {request.declineEmailError ? `: ${request.declineEmailError}` : ''}
                                                </Typography>
                                            )}
                                        </TableCell>

                                        <TableCell align="right">
                                            <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                                                {open && BUTTON[agreement.status] && request.email && canSendAgreement && (
                                                    <Button
                                                        size="small"
                                                        variant={agreement.status === 'none' ? 'contained' : 'outlined'}
                                                        onClick={() => {
                                                            setDialogError(null);
                                                            setConfirming(request);
                                                        }}
                                                    >
                                                        {BUTTON[agreement.status]}
                                                    </Button>
                                                )}

                                                {isSuperAdmin && request.stage === 'applied' && request.email && (
                                                    <Button
                                                        size="small"
                                                        color="error"
                                                        onClick={() => {
                                                            setDialogError(null);
                                                            setDeclining(request);
                                                        }}
                                                    >
                                                        Decline
                                                    </Button>
                                                )}
                                            </Stack>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}

            {confirming && (
                <Dialog open onClose={saving ? undefined : () => setConfirming(null)} maxWidth="sm" fullWidth>
                    <DialogTitle sx={{ fontSize: '1.1rem' }}>{BUTTON[confirming.agreement.status]}?</DialogTitle>

                    <DialogContent dividers sx={{ '& > * + *': { mt: 2 } }}>
                        <Typography>{describeAction(confirming)}</Typography>

                        {dialogError && <Alert severity="error">{dialogError}</Alert>}
                    </DialogContent>

                    <DialogActions>
                        <Button size="small" onClick={() => setConfirming(null)} disabled={saving}>
                            Cancel
                        </Button>
                        <Button size="small" variant="contained" onClick={handleConfirm} disabled={saving}>
                            {saving ? 'Sending...' : 'Send email'}
                        </Button>
                    </DialogActions>
                </Dialog>
            )}

            {declining && (
                <Dialog open onClose={saving ? undefined : () => setDeclining(null)} maxWidth="sm" fullWidth>
                    <DialogTitle sx={{ fontSize: '1.1rem' }}>Decline this request?</DialogTitle>

                    <DialogContent dividers sx={{ '& > * + *': { mt: 2 } }}>
                        <Typography>This declines the request and emails {declining.email} to say you are not going ahead. It cannot be undone. This is the email that will be sent:</Typography>

                        <DeclinePreview requestId={declining.id} />

                        {dialogError && <Alert severity="error">{dialogError}</Alert>}
                    </DialogContent>

                    <DialogActions>
                        <Button size="small" onClick={() => setDeclining(null)} disabled={saving}>
                            Cancel
                        </Button>
                        <Button size="small" variant="contained" color="error" onClick={handleDecline} disabled={saving}>
                            {saving ? 'Declining...' : 'Decline and send email'}
                        </Button>
                    </DialogActions>
                </Dialog>
            )}

            {inviting && (
                <Dialog open onClose={saving ? undefined : () => setInviting(false)} maxWidth="sm" fullWidth>
                    <DialogTitle sx={{ fontSize: '1.1rem' }}>Invite an existing Rescue Partner</DialogTitle>

                    <DialogContent dividers sx={{ '& > * + *': { mt: 2 } }}>
                        <Typography>This emails the person a link to sign the Rescue Partner Agreement. After that they fill in the form and you approve them.</Typography>

                        <TextField fullWidth required label="First name" value={invitation.firstName} disabled={saving} onChange={(event) => setInvitation((current) => ({ ...current, firstName: event.target.value }))} />
                        <TextField fullWidth required label="Last name" value={invitation.lastName} disabled={saving} onChange={(event) => setInvitation((current) => ({ ...current, lastName: event.target.value }))} />
                        <TextField fullWidth required type="email" label="Email" value={invitation.email} disabled={saving} onChange={(event) => setInvitation((current) => ({ ...current, email: event.target.value }))} />

                        {dialogError && <Alert severity="error">{dialogError}</Alert>}
                    </DialogContent>

                    <DialogActions>
                        <Button size="small" onClick={() => setInviting(false)} disabled={saving}>
                            Cancel
                        </Button>
                        <Button
                            size="small"
                            variant="contained"
                            onClick={handleInvite}
                            disabled={saving || !invitation.firstName.trim() || !invitation.lastName.trim() || !invitation.email.trim()}
                        >
                            {saving ? 'Sending...' : 'Send agreement'}
                        </Button>
                    </DialogActions>
                </Dialog>
            )}
        </Stack>
    );
}

export default WixRescuerRequests;
