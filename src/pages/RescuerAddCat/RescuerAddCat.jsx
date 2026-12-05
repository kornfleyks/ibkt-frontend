import { useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, IconButton, Stack, Tab, Tabs, TextField } from '@mui/material';

import PageHeader from '../../components/PageHeader';
import { AddIcon, CloseIcon } from '../../components/icons';
import { addPortalCat, addPortalCatGroup, getPortalOptions } from '../../services/RescuerPortalService';

// "Misty", "Misty and Smoke", "Misty, Smoke and Ash".
function joinNames(names) {
    return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
}

// The portal's Add Cat page: only the name of each cat. "Start the form" makes
// the cats (Intake, theirs) with their Cat IDs and opens the cat form (Form B,
// pages/RescuerCatForm), where the rest is filled in and saved as a draft. Like
// the staff Add Cat form, "Add Another Cat" adds more cats at once: they are
// created together and linked as a bonded group, up to the Max Bonded Cats
// setting. Each cat has its own form.
function RescuerAddCat() {
    const navigate = useNavigate();
    const [names, setNames] = useState(['']);
    const [activeIndex, setActiveIndex] = useState(0);
    const [maxBondedCats, setMaxBondedCats] = useState(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);

    // Until the setting is known, only one cat can be added.
    const maxCats = maxBondedCats ?? 1;

    useEffect(() => {
        let cancelled = false;

        getPortalOptions()
            .then((data) => !cancelled && setMaxBondedCats(data.maxBondedCats ?? 1))
            .catch((err) => console.error('Failed to load the settings:', err));

        return () => {
            cancelled = true;
        };
    }, []);

    function setName(index, value) {
        setNames((current) => current.map((name, i) => (i === index ? value : name)));
    }

    function addAnotherCat() {
        setNames((current) => [...current, '']);
        setActiveIndex(names.length);
    }

    function removeCat(index) {
        setNames((current) => current.filter((_, i) => i !== index));
        setActiveIndex((current) => Math.max(0, current >= index ? current - 1 : current));
    }

    async function handleStart() {
        const missingName = names.findIndex((name) => !name.trim());

        if (missingName !== -1) {
            setActiveIndex(missingName);
            setError(names.length > 1 ? `Cat ${missingName + 1} needs a name.` : 'The cat needs a name.');
            return;
        }

        setSaving(true);
        setError(null);

        try {
            const cats = names.length === 1 ? [await addPortalCat({ name: names[0].trim() })] : (await addPortalCatGroup(names.map((name) => ({ name: name.trim() })))).cats;
            const added = cats.map((cat) => cat.name);

            navigate(`/rescuer/cats/${cats[0].id}/form`, {
                state: {
                    notice:
                        cats.length > 1
                            ? `${joinNames(added)} were added as a bonded group. This is the form of ${added[0]}. Fill in the form of each of the others from My Cats.`
                            : `${added[0]} was added. Fill in what you know and press "Save draft". You can come back to finish it.`,
                },
            });
        } catch (err) {
            console.error('Failed to add the cat:', err);
            setError(err.message || 'Failed to add the cat.');
            setSaving(false);
        }
    }

    return (
        <>
            <PageHeader title="Add Cat" subtitle="Start with the name. You fill in the rest on the next page, and you can save it as a draft." />

            <Stack spacing={2}>
                {names.length > 1 && (
                    <Alert severity="info">
                        Adding {names.length} cats as a bonded group. Each cat has its own form, and they will be linked together as bonded once they are added.
                    </Alert>
                )}

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Tabs value={activeIndex} onChange={(event, value) => setActiveIndex(value)} variant="scrollable" scrollButtons="auto" sx={{ flex: 1, minHeight: 0 }}>
                        {names.map((name, index) => (
                            <Tab
                                key={index}
                                sx={{ minHeight: 0 }}
                                label={
                                    <Stack direction="row" alignItems="center" spacing={0.5}>
                                        <span>{name || `Cat ${index + 1}`}</span>
                                        {names.length > 1 && (
                                            <IconButton
                                                size="small"
                                                component="span"
                                                aria-label={`Remove Cat ${index + 1}`}
                                                disabled={saving}
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    removeCat(index);
                                                }}
                                            >
                                                <CloseIcon sx={{ fontSize: 14 }} />
                                            </IconButton>
                                        )}
                                    </Stack>
                                }
                            />
                        ))}
                    </Tabs>

                    <Button size="small" startIcon={<AddIcon />} onClick={addAnotherCat} disabled={saving || names.length >= maxCats}>
                        Add Another Cat
                    </Button>
                </Box>

                {maxBondedCats != null && names.length >= maxCats && names.length > 1 && <Alert severity="info">A bonded group can have at most {maxCats} cats.</Alert>}

                <TextField
                    required
                    fullWidth
                    size="small"
                    label={names.length > 1 ? `Name of cat ${activeIndex + 1}` : 'Name'}
                    value={names[activeIndex] ?? ''}
                    disabled={saving}
                    onChange={(event) => setName(activeIndex, event.target.value)}
                    onKeyDown={(event) => event.key === 'Enter' && handleStart()}
                    slotProps={{ htmlInput: { maxLength: 255 } }}
                    sx={{ maxWidth: 420 }}
                />

                {error && <Alert severity="error">{error}</Alert>}

                <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                    <Button component={RouterLink} to="/rescuer" disabled={saving}>
                        Cancel
                    </Button>

                    <Button variant="contained" onClick={handleStart} disabled={saving}>
                        {saving ? 'Starting...' : 'Start the form'}
                    </Button>
                </Stack>
            </Stack>
        </>
    );
}

export default RescuerAddCat;
