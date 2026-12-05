import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Button, Card, CardContent, Chip, CircularProgress, Stack, Typography } from '@mui/material';

import PageHeader from '../../components/PageHeader';
import useAuth from '../../hooks/useAuth';
import useDateFormat from '../../hooks/useDateFormat';
import { acceptUpdate, dismissUpdate, getUpdatesToReview } from '../../services/CheckInService';

const LABELS = {
    howDoing: 'How the cat is doing',
    health: 'Health changes or vet visits',
    behaviour: 'Changes in behaviour',
    anythingElse: 'Anything else',
};

const KIND_LABELS = { photos: 'photo', videos: 'video', medicalDocuments: 'document' };

// "Updates to review" (docs/cat-checkins.md): the answers to the check-ins about listed
// cats, and the news a Rescue Partner sent with "Send an update". Nothing changes on the cat
// until a Super Admin (Mia) accepts the update. Accepting adds the news to the cat's notes,
// moves new photos, videos and documents to the cat, restarts the cat's update clock and
// asks for a new advert draft. Dismissing leaves the cat as it is.
function UpdatesToReview() {
    const { isSuperAdmin } = useAuth();
    const { formatDateTime } = useDateFormat();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(null);
    const [notice, setNotice] = useState(null);
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        let cancelled = false;

        getUpdatesToReview()
            .then((data) => {
                if (!cancelled) {
                    setItems(data);
                    setError(null);
                }
            })
            .catch((err) => {
                console.error('Failed to load the updates:', err);

                if (!cancelled) setError(err.message || 'Failed to load the updates.');
            })
            .finally(() => !cancelled && setLoading(false));

        return () => {
            cancelled = true;
        };
    }, [reloadKey]);

    async function decide(item, action) {
        setBusy(item.id);
        setNotice(null);
        setError(null);

        try {
            if (action === 'accept') {
                const result = await acceptUpdate(item.id);

                setNotice({ severity: 'success', text: `Accepted the update for ${item.catName}. ${result.notes.join(' ')}` });
            } else {
                await dismissUpdate(item.id);
                setNotice({ severity: 'info', text: `Dismissed the update for ${item.catName}. The cat was not changed.` });
            }

            setReloadKey((key) => key + 1);
        } catch (err) {
            console.error('Failed to decide the update:', err);
            setError(err.message || 'Failed to save your decision.');
        } finally {
            setBusy(null);
        }
    }

    const waiting = items.filter((item) => item.status === 'answered');
    const decided = items.filter((item) => item.status !== 'answered');

    function ItemCard({ item }) {
        const answers = item.answers ?? {};
        const files = item.pendingFiles ?? [];

        return (
            <Card>
                <CardContent>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 0.5 }}>
                        <Typography variant="h6" component="h2">
                            <RouterLink to={`/cats/${item.catId}`}>{item.catName}</RouterLink>
                            {item.catCode && (
                                <Typography component="span" variant="subtitle1" color="text.secondary" sx={{ ml: 1.5, fontWeight: 400 }}>
                                    {item.catCode}
                                </Typography>
                            )}
                        </Typography>
                        {item.urgent && <Chip size="small" color="error" label="Urgent" />}
                        {item.status === 'accepted' && <Chip size="small" color="success" variant="outlined" label={`Accepted by ${item.decidedBy}`} />}
                        {item.status === 'dismissed' && <Chip size="small" variant="outlined" label={`Dismissed by ${item.decidedBy}`} />}
                    </Stack>

                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                        From {item.recipientName || 'the Rescue Partner'} on {item.answeredAt ? formatDateTime(new Date(item.answeredAt)) : 'N/A'}
                        {item.source === 'partner' ? ' (sent as an update)' : ''}
                    </Typography>

                    <Typography variant="body2" sx={{ py: 0.25 }}>
                        <strong>Still with them:</strong> {answers.stillWith ?? 'N/A'}
                        {answers.otherText ? `: ${answers.otherText}` : ''}
                    </Typography>

                    {Object.entries(LABELS).map(([key, label]) =>
                        answers[key] ? (
                            <Typography key={key} variant="body2" sx={{ py: 0.25, overflowWrap: 'anywhere' }}>
                                <strong>{label}:</strong> {answers[key]}
                            </Typography>
                        ) : null,
                    )}

                    {files.length > 0 && (
                        <Typography variant="body2" sx={{ py: 0.25 }}>
                            <strong>New files:</strong> {files.map((file) => `${file.name} (${KIND_LABELS[file.kind] ?? 'file'})`).join(', ')}
                        </Typography>
                    )}

                    {item.status === 'answered' && isSuperAdmin && (
                        <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
                            <Button size="small" variant="contained" disabled={busy === item.id} onClick={() => decide(item, 'accept')}>
                                {busy === item.id ? 'Saving...' : 'Accept'}
                            </Button>
                            <Button size="small" disabled={busy === item.id} onClick={() => decide(item, 'dismiss')}>
                                Dismiss
                            </Button>
                        </Stack>
                    )}
                </CardContent>
            </Card>
        );
    }

    return (
        <>
            <PageHeader title="Updates to review" subtitle="News about listed cats, from the check-ins and from Rescue Partners. Nothing changes on a cat until Mia accepts it." />

            {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error}
                </Alert>
            )}

            {notice && (
                <Alert severity={notice.severity} sx={{ mb: 2 }} onClose={() => setNotice(null)}>
                    {notice.text}
                </Alert>
            )}

            {loading ? (
                <Stack sx={{ alignItems: 'center', py: 4 }}>
                    <CircularProgress size={28} sx={{ color: 'text.secondary' }} />
                </Stack>
            ) : (
                <Stack spacing={2}>
                    {!isSuperAdmin && waiting.length > 0 && <Alert severity="info">Only Mia can accept or dismiss an update. You can read them here.</Alert>}

                    {waiting.length === 0 ? <Typography color="text.secondary">No updates are waiting.</Typography> : waiting.map((item) => <ItemCard key={item.id} item={item} />)}

                    {decided.length > 0 && (
                        <>
                            <Typography variant="h6" component="h2" sx={{ mt: 2 }}>
                                Decided in the last 30 days
                            </Typography>
                            {decided.map((item) => (
                                <ItemCard key={item.id} item={item} />
                            ))}
                        </>
                    )}
                </Stack>
            )}
        </>
    );
}

export default UpdatesToReview;
