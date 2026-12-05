import { Box } from '@mui/material';
import { useTheme } from '@mui/material/styles';

import logo from '../../assets/brand/ibkt-logo.png';

// The Itty Bitty Kitty Tails logo (IBKT Brand Guidelines 2026, full colour). It
// is for the pages a partner sees before they are approved, where Oriel is not
// introduced yet (client, 2 Dec 2026): the agreement and the Rescue Partner
// form. The full-colour file is for light backgrounds, so on the dark theme it
// sits on a Cream plate. `height` is in px; the width follows the artwork.
function IbktMark({ height = 140, sx }) {
    const dark = useTheme().palette.mode === 'dark';

    return (
        <Box
            component="img"
            src={logo}
            alt="Itty Bitty Kitty Tails"
            sx={{
                display: 'block',
                height,
                width: 'auto',
                maxWidth: '100%',
                ...(dark ? { bgcolor: '#fbf6ee', borderRadius: 3, p: 1.5 } : {}),
                ...sx,
            }}
        />
    );
}

export default IbktMark;
