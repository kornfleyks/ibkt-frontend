import { DATE_FORMATS, DEFAULT_PREFERENCES } from "../constants/preferences";

// Dates in the user's chosen format (Settings > Date format). Components
// normally use the useDateFormat hook, which supplies the format.

function pad(number) {
  return String(number).padStart(2, "0");
}

function isValidDate(date) {
  return date instanceof Date && !Number.isNaN(date.getTime());
}

// A Date from what the server sends: a Date, a timestamp, an ISO date and time ("2026-12-09T19:12:13.000Z"), or a plain
// "YYYY-MM-DD" date, which is read as a local date so it keeps its day. Other values are returned unchanged.
function toDate(value) {
  if (typeof value === "number") return new Date(value);
  if (typeof value !== "string" || !value.trim()) return value;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return parseDateOnly(value.trim());

  return new Date(value);
}

// "" for a missing or invalid date.
export function formatDate(value, format = DEFAULT_PREFERENCES.dateFormat) {
  const date = toDate(value);

  if (!isValidDate(date)) {
    return "";
  }

  const day = pad(date.getDate());
  const month = pad(date.getMonth() + 1);
  const year = date.getFullYear();

  switch (format) {
    case DATE_FORMATS.DMY:
      return `${day}/${month}/${year}`;
    case DATE_FORMATS.ISO:
      return `${year}-${month}-${day}`;
    default:
      return `${month}/${day}/${year}`;
  }
}

// Date plus hours:minutes (the time keeps the browser's 12/24-hour style).
export function formatDateTime(value, format = DEFAULT_PREFERENCES.dateFormat) {
  const date = toDate(value);

  if (!isValidDate(date)) {
    return "";
  }

  return `${formatDate(date, format)} ${date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}

// A "YYYY-MM-DD..." string (e.g. a Monday date column's text) as a local
// date. `new Date(string)` would read it as UTC midnight and can show the
// previous day west of UTC. Null if it doesn't start with a date.
export function parseDateOnly(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? "");

  if (!match) {
    return null;
  }

  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}
