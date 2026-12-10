// A cat's age from its date of birth, shared by the server (flights) and the app (the listing check).

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Whole months from a date of birth (YYYY-MM-DD, a longer date-time is cut to its date) to `now`. null when the date is
// missing or not a date.
export function ageInMonths(dateOfBirth, now = Date.now()) {
  const text = String(dateOfBirth ?? "").slice(0, 10);

  if (!DATE_PATTERN.test(text) || Number.isNaN(Date.parse(`${text}T00:00:00Z`))) return null;

  const born = new Date(`${text}T00:00:00Z`);
  const today = new Date(now);
  const months = (today.getUTCFullYear() - born.getUTCFullYear()) * 12 + today.getUTCMonth() - born.getUTCMonth();

  return today.getUTCDate() < born.getUTCDate() ? months - 1 : months;
}

// True only when the date of birth is known and the cat is younger than `months`.
export function isYoungerThan(dateOfBirth, months, now = Date.now()) {
  const age = ageInMonths(dateOfBirth, now);

  return age !== null && age < months;
}
