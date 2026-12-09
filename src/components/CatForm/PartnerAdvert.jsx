import { Stack, Typography } from '@mui/material';

import { PORTAL_CONTACT_EMAIL } from '../../constants/rescuerPortal';

// The advert IBKT approved for a cat, read only, for its Rescue Partner (client brief, 2 Dec 2026): so they can spot anything
// wrong about their cat and tell IBKT. `live` is what GET /api/rescuer-portal/cats/:id/advert answers.
function PartnerAdvert({ catName, live }) {
    return (
        <Stack spacing={1.5}>
            <Typography variant="body2" color="text.secondary">
                This is the advert IBKT approved. You cannot change it here. If anything about {catName} is wrong, tell IBKT at {PORTAL_CONTACT_EMAIL}.
            </Typography>
            <Typography variant="h6" component="h3">
                {live.tagline}
            </Typography>
            <Typography variant="body2" color="text.secondary">
                {live.availability}. {live.factsLine}
            </Typography>
            <Typography sx={{ whiteSpace: 'pre-wrap' }}>{live.frontWindow}</Typography>
            <Typography sx={{ whiteSpace: 'pre-wrap' }}>{live.body}</Typography>
        </Stack>
    );
}

export default PartnerAdvert;
