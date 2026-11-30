import { MenuItem, TextField } from '@mui/material';

import { CREATION_ORDERS } from '../../utils/creationOrder';

// The "Order by date added" list that sits next to a page's search box. `value`
// and `onChange(value)` come from the hook useCreationOrder.
function OrderByDateField({ value, onChange, sx }) {
    return (
        <TextField
            select
            size="small"
            label="Order by date added"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            sx={{ width: { xs: '100%', sm: 220 }, flexShrink: 0, ...sx }}
        >
            {CREATION_ORDERS.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                    {option.label}
                </MenuItem>
            ))}
        </TextField>
    );
}

export default OrderByDateField;
