import { IconButton, InputAdornment, TextField } from '@mui/material';

import { CloseIcon } from '../icons';

// A search box with a small X at its right end that clears it. The X is shown
// only while there is text. It takes the props of a TextField, and `onChange`
// is called the same way as for a typed change (with an event-like object whose
// target.value is ""), so a page's existing handler needs no change. Pass
// `onClear` to do something else when the X is pressed. An adornment already in
// `slotProps.input` (for example a search icon at the start) is kept.
function SearchField({ value, onChange, onClear, disabled, slotProps, ...props }) {
    const input = slotProps?.input ?? {};

    function clear() {
        if (onClear) {
            onClear();
        } else {
            onChange({ target: { value: '' } });
        }
    }

    return (
        <TextField
            {...props}
            value={value}
            onChange={onChange}
            disabled={disabled}
            slotProps={{
                ...slotProps,
                input: {
                    ...input,
                    endAdornment: value ? (
                        <InputAdornment position="end">
                            <IconButton size="small" edge="end" aria-label="Clear search" disabled={disabled} onClick={clear}>
                                <CloseIcon fontSize="small" />
                            </IconButton>
                        </InputAdornment>
                    ) : (
                        input.endAdornment ?? null
                    ),
                },
            }}
        />
    );
}

export default SearchField;
