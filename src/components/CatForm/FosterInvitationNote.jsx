import { Typography } from '@mui/material';

import useDateFormat from '../../hooks/useDateFormat';

// What happened to the last link sent to a foster for a cat, in a line: sent,
// opened or saved (`invitation` comes from the server, server/catForm/invitations.js).
function FosterInvitationNote({ invitation }) {
    const { formatDate } = useDateFormat();

    if (!invitation) return null;

    const sent = invitation.sentAt ? formatDate(new Date(invitation.sentAt)) : '';
    let text;

    if (invitation.state === 'saved') {
        text = `${invitation.fosterName} filled in the profile${invitation.savedAt ? ` (saved ${formatDate(new Date(invitation.savedAt))})` : ''}. Have a look, add anything missing and press Submit.`;
    } else if (invitation.state === 'opened') {
        text = `${invitation.fosterName} opened the link${sent ? ` sent on ${sent}` : ''} but has not saved anything yet.`;
    } else {
        text = `Link sent to ${invitation.fosterName}${sent ? ` on ${sent}` : ''}. They have not opened it yet.`;
    }

    return (
        <Typography variant="body2" color="text.secondary">
            {text}
            {invitation.expired && invitation.state !== 'saved' ? ' The link has expired: ask again to send a new one.' : ''}
        </Typography>
    );
}

export default FosterInvitationNote;
