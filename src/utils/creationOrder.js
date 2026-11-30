// How the list pages are ordered by the day each record was added. Newest
// first is the default. Used with the hook useCreationOrder and the field
// OrderByDateField, so every list orders the same way.
export const CREATION_ORDERS = [
    { value: 'newest', label: 'Newest first' },
    { value: 'oldest', label: 'Oldest first' },
];

export const DEFAULT_CREATION_ORDER = 'newest';

// A comparator for `createdAt` (a Date, a date string or empty). A record
// without a date goes last in either direction.
export function byCreationDate(direction) {
    return (a, b) => {
        const first = a.createdAt ? new Date(a.createdAt).getTime() : null;
        const second = b.createdAt ? new Date(b.createdAt).getTime() : null;

        if (first === null && second === null) return 0;
        if (first === null) return 1;
        if (second === null) return -1;

        return direction === 'oldest' ? first - second : second - first;
    };
}

// The records ordered by the day they were added, as a new array.
export function sortByCreationDate(records, direction) {
    return [...records].sort(byCreationDate(direction));
}
