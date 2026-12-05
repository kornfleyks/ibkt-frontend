import { Autocomplete, Checkbox, FormControl, FormControlLabel, FormGroup, FormHelperText, FormLabel, Grid, MenuItem, TextField } from '@mui/material';

import SectionCard from '../Common/SectionCard';
import { PROFILE_SECTIONS, splitMulti } from '../../constants/catProfile';

// The label stays above the box when it has text: a browser filling the box in
// did not move it, so it sat on top of the text.
const shrink = (value) => (value ? true : undefined);

function Field({ field, value, options, disabled, error, onChange }) {
    const common = { fullWidth: true, size: 'small', label: field.label, disabled, error: Boolean(error), helperText: error || field.helper };

    switch (field.input) {
        case 'select':
            return (
                <TextField select {...common} value={value ?? ''} onChange={(event) => onChange(event.target.value)} slotProps={{ inputLabel: { shrink: shrink(value) } }}>
                    <MenuItem value="">-</MenuItem>
                    {field.options.map((option) => (
                        <MenuItem key={option} value={option}>
                            {field.optionLabels?.[option] ?? option}
                        </MenuItem>
                    ))}
                </TextField>
            );

        case 'multi': {
            const picked = splitMulti(value);

            return (
                <FormControl component="fieldset" disabled={disabled} error={Boolean(error)} fullWidth>
                    <FormLabel component="legend" sx={{ mb: 0.5 }}>
                        {field.label}
                    </FormLabel>
                    <FormGroup row>
                        {field.options.map((option) => (
                            <FormControlLabel
                                key={option}
                                control={
                                    <Checkbox
                                        size="small"
                                        checked={picked.includes(option)}
                                        onChange={(event) => onChange(event.target.checked ? [...picked, option] : picked.filter((item) => item !== option))}
                                    />
                                }
                                label={option}
                                sx={{ minWidth: 160 }}
                            />
                        ))}
                    </FormGroup>
                    {(error || field.helper) && <FormHelperText>{error || field.helper}</FormHelperText>}
                </FormControl>
            );
        }

        case 'confirm':
            return (
                <FormControl disabled={disabled} error={Boolean(error)}>
                    <FormControlLabel control={<Checkbox size="small" checked={value === true} onChange={(event) => onChange(event.target.checked)} />} label={field.label} />
                    {error && <FormHelperText>{error}</FormHelperText>}
                </FormControl>
            );

        case 'list':
            return (
                <Autocomplete
                    freeSolo
                    size="small"
                    disabled={disabled}
                    options={options[field.optionsKey] ?? []}
                    inputValue={value ?? ''}
                    onInputChange={(event, text) => onChange(text)}
                    renderInput={(params) => <TextField {...params} label={field.label} helperText="Not on the list? Type it in and IBKT will check it." />}
                />
            );

        case 'date':
            return (
                <TextField
                    {...common}
                    type="date"
                    value={value ?? ''}
                    onChange={(event) => onChange(event.target.value)}
                    slotProps={{ inputLabel: { shrink: true }, htmlInput: field.futureOk ? undefined : { max: new Date().toISOString().slice(0, 10) } }}
                />
            );

        default:
            return (
                <TextField
                    {...common}
                    required={field.required}
                    multiline={field.input === 'longText'}
                    minRows={field.input === 'longText' ? 2 : undefined}
                    value={value ?? ''}
                    onChange={(event) => onChange(event.target.value)}
                    slotProps={{ inputLabel: { shrink: shrink(value) } }}
                />
            );
    }
}

// The questions of Form B (constants/catProfile.js), section by section.
// Controlled: the page keeps `values` ({ key: answer }, a multi answer as a
// list) and `errors` ({ key: message }). `options` is { breed: [...], colour: [...] }.
// `omitKeys` hides fields by key (the foster's page leaves out the name and the microchip number).
function CatProfileFields({ values, onChange, errors = {}, options, disabled, omitKeys = [] }) {
    return (
        <>
            {PROFILE_SECTIONS.map((section) => (
                <SectionCard key={section.id} title={section.title}>
                    {section.intro && <FormHelperText sx={{ mt: -1, mb: 2, mx: 0 }}>{section.intro}</FormHelperText>}

                    <Grid container spacing={1.5}>
                        {section.fields
                            .filter((field) => !omitKeys.includes(field.key) && (!field.showIf || field.showIf(values)))
                            .map((field) => (
                                <Grid key={field.key} size={{ xs: 12, sm: field.input === 'longText' || field.input === 'multi' || field.input === 'confirm' ? 12 : 6 }}>
                                    <Field
                                        field={field}
                                        value={values[field.key]}
                                        options={options}
                                        disabled={disabled}
                                        error={errors[field.key]}
                                        onChange={(value) => onChange(field.key, value)}
                                    />
                                </Grid>
                            ))}
                    </Grid>
                </SectionCard>
            ))}
        </>
    );
}

export default CatProfileFields;
