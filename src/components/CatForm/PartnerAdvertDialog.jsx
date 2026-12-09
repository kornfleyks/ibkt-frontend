import { useEffect, useState } from 'react';
import { Alert, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack } from '@mui/material';

import PartnerAdvert from './PartnerAdvert';
import { getPortalAdvert } from '../../services/RescuerPortalService';

// The approved advert of one of the partner's cats, opened from the My Cats card. Mounted only while open.
function PartnerAdvertDialog({ cat, onClose }) {
    const [advert, setAdvert] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        let cancelled = false;

        getPortalAdvert(cat.id)
            .then((data) => !cancelled && setAdvert(data))
            .catch((err) => !cancelled && setError(err.message || 'The advert could not be loaded.'));

        return () => {
            cancelled = true;
        };
    }, [cat.id]);

    return (
        <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
            <DialogTitle>{`${cat.name}'s advert`}</DialogTitle>

            <DialogContent dividers>
                {error && <Alert severity="warning">{error}</Alert>}

                {!advert && !error && (
                    <Stack sx={{ alignItems: 'center', py: 2 }}>
                        <CircularProgress size={24} sx={{ color: 'text.secondary' }} />
                    </Stack>
                )}

                {advert && !advert.live && <Alert severity="info">There is no approved advert for {cat.name} yet.</Alert>}

                {advert?.live && <PartnerAdvert catName={cat.name} live={advert.live} />}
            </DialogContent>

            <DialogActions>
                <Button onClick={onClose}>Close</Button>
            </DialogActions>
        </Dialog>
    );
}

export default PartnerAdvertDialog;
