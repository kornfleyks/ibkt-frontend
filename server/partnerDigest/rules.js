// The rules of the daily list for a Rescue Partner (client brief, 8 Dec 2026; docs/partner-daily-email.md). No database and no
// email here, so the sorting, the wording and the subject are easy to test.

export const DUE_SOON_DAYS = 2;
// A cat that is still Intake is due for its form this many days after it was added.
export const FORM_DEADLINE_DAYS = 9;
// The email goes out from 9am UAE time (UTC+4, no summer time), which is 05:00 UTC.
export const SEND_HOUR_UTC = 5;

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// "2026-12-09" for a time. The UTC date is the UAE date at 9am.
export const dayOf = (now) => new Date(now).toISOString().slice(0, 10);

// The date `days` after a date or an ISO time, as "YYYY-MM-DD" (negative days go back).
export function addDays(date, days) {
  return new Date(Date.parse(`${String(date).slice(0, 10)}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

// "overdue" (past its deadline), "soon" (due within 2 days, today included) or "todo" (a later deadline, or none).
export function stateOf(dueDate, today) {
  if (!DATE_PATTERN.test(String(dueDate ?? ""))) return "todo";
  if (dueDate < today) return "overdue";

  return dueDate <= addDays(today, DUE_SOON_DAYS) ? "soon" : "todo";
}

const dateText = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// The open tasks in the order of the email: overdue first, then due soon, then the rest, each group by deadline (no deadline last).
// Every task is { key, catName, title, line, dueDate | null, path }; the result adds `state`.
export function orderTasks(tasks, today) {
  const rank = { overdue: 0, soon: 1, todo: 2 };

  return tasks
    .map((task) => ({ ...task, state: stateOf(task.dueDate, today) }))
    .sort((a, b) => rank[a.state] - rank[b.state] || (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.catName.localeCompare(b.catName));
}

// "3 things to do", "1 thing to do".
export const thingsText = (count) => `${count} ${count === 1 ? "thing" : "things"} to do`;

export function subjectFor({ taskCount, newsCount }) {
  if (taskCount > 0) return `Your IBKT list for today: ${thingsText(taskCount)}`;

  return newsCount === 1 ? "News about your cat from IBKT" : "News about your cats from IBKT";
}

// The entry of one task in the email.
export function taskBlock(task, url) {
  const when = task.dueDate ? (task.state === "overdue" ? `Overdue since ${dateText(task.dueDate)}` : `Due ${dateText(task.dueDate)}`) : null;

  return { title: task.title, lines: [task.line, ...(when ? [when] : [])], button: { label: task.buttonLabel, url } };
}

export { dateText };
