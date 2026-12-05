import { Box, Chip, Stack, Typography } from '@mui/material';

import SectionCard from '../../../Common/SectionCard';
import { PROFILE_SECTIONS } from '../../../../constants/catProfile';

// What a field's answer says, or '' for an answer nobody gave. The board answers
// "N/A", "Unknown" or "No" for some statuses that were never filled in, so those
// show only when the form could have set them.
function answerText(field, cat) {
    const value = cat[field.key];

    if (field.input === 'confirm') return value === true ? 'Yes' : '';
    if (value === undefined || value === null || value === '' || value === 'N/A') return '';
    if (field.optionLabels?.[value]) return field.optionLabels[value];

    return String(value);
}

// 2026-12-02 as 02/12/2026, the way IBKT writes dates.
const ukDate = (day) => String(day).split('-').reverse().join('/');

// The answers of Form B, the cat form (constants/catProfile.js), as the Rescue
// Partner or foster gave them, read-only. Staff change a value in the page's own
// sections; this lists everything the form asked, so nothing the partner wrote is out of sight.
function FormAnswersCard({ cat }) {
    return (
        <SectionCard title="Cat form answers">
            <Stack direction="row" spacing={1} sx={{ mb: 2, alignItems: 'center', flexWrap: 'wrap' }}>
                {cat.formSubmittedAt ? (
                    <Chip size="small" color="success" label={`Submitted ${ukDate(cat.formSubmittedAt)}${cat.formConfirmedBy ? ` by ${cat.formConfirmedBy}` : ''}`} />
                ) : (
                    <Chip size="small" label="Not submitted yet" />
                )}
            </Stack>

            <Stack spacing={2}>
                {PROFILE_SECTIONS.map((section) => {
                    const answered = section.fields.map((field) => ({ field, text: answerText(field, cat) })).filter((entry) => entry.text !== '');

                    if (answered.length === 0) return null;

                    return (
                        <Box key={section.id}>
                            <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                                {section.title}
                            </Typography>

                            {answered.map(({ field, text }) => (
                                <Typography key={field.key} variant="body2" sx={{ py: 0.25, overflowWrap: 'anywhere' }}>
                                    <Box component="span" sx={{ fontWeight: 600, color: 'text.secondary' }}>
                                        {field.label}:{' '}
                                    </Box>
                                    {field.input === 'date' ? ukDate(text.slice(0, 10)) : text}
                                </Typography>
                            ))}
                        </Box>
                    );
                })}
            </Stack>
        </SectionCard>
    );
}

export default FormAnswersCard;
