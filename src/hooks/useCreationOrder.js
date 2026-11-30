import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

import { CREATION_ORDERS, DEFAULT_CREATION_ORDER } from '../utils/creationOrder';

// The order of a list by the day each record was added, kept in the page
// address (?sort=oldest) so it survives a reload and can be linked to. Newest
// first is the default and adds nothing to the address. Returns
// [order, setOrder].
function useCreationOrder() {
    const [searchParams, setSearchParams] = useSearchParams();
    const param = searchParams.get('sort');
    const order = CREATION_ORDERS.some((option) => option.value === param) ? param : DEFAULT_CREATION_ORDER;

    const setOrder = useCallback(
        (value) => {
            setSearchParams(
                (current) => {
                    const next = new URLSearchParams(current);

                    if (value === DEFAULT_CREATION_ORDER) {
                        next.delete('sort');
                    } else {
                        next.set('sort', value);
                    }

                    return next;
                },
                { replace: true },
            );
        },
        [setSearchParams],
    );

    return [order, setOrder];
}

export default useCreationOrder;
