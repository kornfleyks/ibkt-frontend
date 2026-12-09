import { useEffect, useState } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Button, Card, CardContent, Chip, CircularProgress, Stack, Typography } from '@mui/material';

import PageHeader from '../../components/PageHeader';
import AskFosterButton from '../../components/CatForm/AskFosterButton';
import FosterInvitationNote from '../../components/CatForm/FosterInvitationNote';
import PartnerAdvertDialog from '../../components/CatForm/PartnerAdvertDialog';
import { getMyCats, getMyTasks } from '../../services/RescuerPortalService';
import { createUpdateLink } from '../../services/CheckInService';
import { PORTAL_CONTACT_EMAIL } from '../../constants/rescuerPortal';
import useDateFormat from '../../hooks/useDateFormat';

function plural(count, word) {
    return `${count} ${word}${count === 1 ? '' : 's'}`;
}

const WELCOME_KEY = 'oriel-rescuer-welcome-seen';

// The welcome is shown on the first visit from this browser. Storage can be
// blocked, then the welcome simply shows each time.
function welcomeSeen() {
    try {
        return localStorage.getItem(WELCOME_KEY) === '1';
    } catch {
        return false;
    }
}

function rememberWelcome() {
    try {
        localStorage.setItem(WELCOME_KEY, '1');
    } catch {
        // Not remembered: the welcome shows again next time.
    }
}

// The portal's home: the cats this rescuer has added, read-only. Nothing
// here can be edited - changes go through IBKT.
function RescuerCats() {
    const { formatDate } = useDateFormat();
    const navigate = useNavigate();
    const [updatingId, setUpdatingId] = useState(null);
    // e.g. "Mittens was added" after the Add Cat page.
    const notice = useLocation().state?.notice;

    const [cats, setCats] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [showWelcome, setShowWelcome] = useState(() => !welcomeSeen());

    // "Send an update": opens the same check-in form the emails link to, for this cat, now.
    async function handleSendUpdate(cat) {
        setUpdatingId(cat.id);
        setError(null);

        try {
            const { code } = await createUpdateLink(cat.id);

            navigate(`/cat-update/${code}`);
        } catch (err) {
            console.error('Failed to start an update:', err);
            setError(err.message || 'Could not start the update.');
            setUpdatingId(null);
        }
    }

    function dismissWelcome() {
        rememberWelcome();
        setShowWelcome(false);
    }

    const rehomed = cats.filter((cat) => cat.status === 'Adopted').length;

    // Raised after a link is sent to a foster, so the list loads again.
    const [reloadKey, setReloadKey] = useState(0);
    const [advertCat, setAdvertCat] = useState(null);
    const [tasks, setTasks] = useState(null);

    // The tasks load apart from the cats: a failure here only leaves the box empty.
    useEffect(() => {
        let cancelled = false;

        getMyTasks()
            .then((data) => !cancelled && setTasks(data))
            .catch((err) => console.error('Failed to load the tasks:', err));

        return () => {
            cancelled = true;
        };
    }, [reloadKey]);

    useEffect(() => {
        let cancelled = false;

        async function load() {
            try {
                const data = await getMyCats();

                if (!cancelled) {
                    setCats(data);
                    setError(null);
                }
            } catch (err) {
                console.error('Failed to load the cats:', err);

                if (!cancelled) setError(err.message || 'Failed to load your cats.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        load();

        return () => {
            cancelled = true;
        };
    }, [reloadKey]);

    return (
        <>
            <PageHeader
                title="My Cats"
                subtitle="The cats you have added and where each one is. You can change a cat's details until IBKT starts working on it."
                actions={
                    <Button variant="contained" component={RouterLink} to="/rescuer/add-cat">
                        Add a cat
                    </Button>
                }
            />

            {showWelcome && (
                <Card sx={{ mb: 3 }}>
                    <CardContent>
                        <Typography variant="h6" component="h2" sx={{ mb: 1 }}>
                            Welcome to Oriel
                        </Typography>

                        <Typography sx={{ mb: 1 }}>
                            Oriel is IBKT's own system. It is where you and IBKT keep every cat you rescue, from the day you add it to the day it goes to its new home.
                        </Typography>

                        <Typography component="ul" sx={{ mt: 0, mb: 2, pl: 3 }}>
                            <li>Add each cat you want to rehome.</li>
                            <li>Keep each cat's details up to date.</li>
                            <li>See where each cat is on the way to a new home.</li>
                        </Typography>

                        <Button size="small" variant="contained" onClick={dismissWelcome}>
                            Got it
                        </Button>
                    </CardContent>
                </Card>
            )}

            {!loading && !error && (
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 3 }}>
                    <Card sx={{ flex: 1 }}>
                        <CardContent>
                            <Typography variant="h4" component="p">
                                {cats.length}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                {cats.length === 1 ? 'Cat with IBKT' : 'Cats with IBKT'}
                            </Typography>
                        </CardContent>
                    </Card>

                    <Card sx={{ flex: 1 }}>
                        <CardContent>
                            <Typography variant="h4" component="p">
                                {rehomed}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                Rehomed through IBKT
                            </Typography>
                        </CardContent>
                    </Card>

                    <Card sx={{ flex: 2 }}>
                        <CardContent>
                            <Typography variant="subtitle1" component="p" sx={{ fontWeight: 700 }}>
                                Tasks you owe
                            </Typography>
                            {tasks && tasks.length > 0 ? (
                                <Stack spacing={1} sx={{ mt: 1 }}>
                                    {tasks.map((task) => (
                                        <Stack key={task.key} direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
                                            {task.state !== 'todo' && <Chip size="small" color={task.state === 'overdue' ? 'error' : 'warning'} label={task.state === 'overdue' ? 'Overdue' : 'Due soon'} />}
                                            <Typography variant="body2" component={RouterLink} to={task.path} sx={{ fontWeight: 600, color: 'text.primary' }}>
                                                {task.title}
                                            </Typography>
                                            <Typography variant="body2" color="text.secondary">
                                                {task.dueDate ? `Due ${formatDate(new Date(`${task.dueDate}T00:00:00`))}` : task.line}
                                            </Typography>
                                        </Stack>
                                    ))}
                                </Stack>
                            ) : (
                                <Typography variant="body2" color="text.secondary">
                                    Nothing to do right now. When IBKT needs something from you, with a deadline, it will show here.
                                </Typography>
                            )}
                        </CardContent>
                    </Card>
                </Stack>
            )}

            {notice && (
                <Alert severity="success" sx={{ mb: 2 }}>
                    {notice}
                </Alert>
            )}

            {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error}
                </Alert>
            )}

            {loading ? (
                <Stack sx={{ alignItems: 'center', py: 4 }}>
                    <CircularProgress size={28} sx={{ color: 'text.secondary' }} />
                </Stack>
            ) : cats.length === 0 && !error ? (
                <Typography color="text.secondary">You have not added any cats yet.</Typography>
            ) : (
                <Stack spacing={2}>
                    {cats.map((cat) => (
                        <Card key={cat.id}>
                            <CardContent>
                                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                                    <Typography variant="h6" component="h2">
                                        {cat.name}
                                        {cat.catCode && (
                                            <Typography component="span" variant="subtitle1" color="text.secondary" sx={{ ml: 1.5, fontWeight: 400 }}>
                                                {cat.catCode}
                                            </Typography>
                                        )}
                                    </Typography>

                                    <Chip label={cat.status || 'N/A'} size="small" />
                                </Stack>

                                <Typography variant="body2" color="text.secondary">
                                    Added {cat.addedAt ? formatDate(cat.addedAt) : 'N/A'}
                                </Typography>

                                <Typography variant="body2" color="text.secondary">
                                    {plural(cat.photoCount, 'photo')} - {plural(cat.videoCount, 'video')} - {plural(cat.documentCount, 'document')}
                                </Typography>

                                {cat.canAddFiles && (
                                    <Stack direction="row" spacing={1} sx={{ mt: 1.5, alignItems: 'center' }}>
                                        <Button size="small" variant="outlined" component={RouterLink} to={`/rescuer/cats/${cat.id}/form`}>
                                            {cat.formSubmitted ? 'Open the form' : 'Continue the form'}
                                        </Button>
                                        <AskFosterButton cat={cat} onSent={() => setReloadKey((key) => key + 1)} />
                                        {cat.formSubmitted && <Chip label="Form submitted" size="small" color="success" variant="outlined" />}
                                    </Stack>
                                )}

                                {cat.advertLive && (
                                    <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
                                        <Button size="small" variant="outlined" onClick={() => setAdvertCat(cat)}>
                                            See the advert
                                        </Button>
                                    </Stack>
                                )}

                                {cat.goingHome?.active && (
                                    <Stack direction="row" spacing={1} sx={{ mt: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
                                        <Button size="small" variant="contained" component={RouterLink} to={`/rescuer/cats/${cat.id}/going-home`}>
                                            Going home checklist
                                        </Button>
                                        <Chip
                                            size="small"
                                            variant="outlined"
                                            color={cat.goingHome.done === cat.goingHome.total ? 'success' : 'warning'}
                                            label={`${cat.goingHome.done} of ${cat.goingHome.total} done${cat.goingHome.dueDate ? `, due ${formatDate(new Date(`${cat.goingHome.dueDate}T00:00:00`))}` : ''}`}
                                        />
                                    </Stack>
                                )}

                                {cat.canAddFiles && cat.invitation && (
                                    <Stack sx={{ mt: 1 }}>
                                        <FosterInvitationNote invitation={cat.invitation} />
                                    </Stack>
                                )}

                                {!cat.canAddFiles && cat.status !== 'Archived' && (
                                    <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
                                        <Button size="small" variant="outlined" disabled={updatingId === cat.id} onClick={() => handleSendUpdate(cat)}>
                                            {updatingId === cat.id ? 'Opening...' : 'Send an update'}
                                        </Button>
                                    </Stack>
                                )}

                                {cat.missing?.length > 0 && (
                                    <>
                                        <Typography variant="body2" sx={{ mt: 1.5, fontWeight: 700 }}>
                                            Still needed before this cat can be listed
                                        </Typography>
                                        <Typography component="ul" variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 0, pl: 3 }}>
                                            {cat.missing.map((item) => (
                                                <li key={item}>{item}</li>
                                            ))}
                                        </Typography>
                                    </>
                                )}
                            </CardContent>
                        </Card>
                    ))}
                </Stack>
            )}

            {advertCat && <PartnerAdvertDialog cat={advertCat} onClose={() => setAdvertCat(null)} />}

            <Typography variant="body2" color="text.secondary" sx={{ mt: 4 }}>
                Questions or changes: <a href={`mailto:${PORTAL_CONTACT_EMAIL}`}>{PORTAL_CONTACT_EMAIL}</a>
            </Typography>
        </>
    );
}

export default RescuerCats;
