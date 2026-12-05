import { CHECKLIST_DUE_DAYS_BEFORE_FLIGHT, LIST_STATUS } from "../../src/constants/goingHome.js";

// The rescuer checklist of an adopted cat (client brief, 30 Nov 2026, 4.2 and 4.4): what must be ready before the flight,
// worked out from the cat's record and the going-home row. Pure, so the rules are easy to test. docs/going-home.md.

const DAY_MS = 24 * 60 * 60 * 1000;
const count = (files) => (Array.isArray(files) ? files.length : 0);
const has = (value) => Boolean(String(value ?? "").trim());
const isChip = (value) => /\d{5,}/.test(String(value ?? "").replace(/\s+/g, ""));

// [{ key, label, done, detail, where }] in the order shown. `detail` says what is missing; `where` says where the rescuer
// fixes it ("cat" the cat form, "list" the going-home list, "crate" the crate training).
export function checklistItems(cat, row) {
  const missingVaccines = [
    ["First Tricat", cat.firstTricat],
    ["Booster Tricat", cat.boosterTricat],
    ["Rabies vaccination", cat.rabiesVaccination],
  ]
    .filter(([, value]) => !has(value))
    .map(([label]) => label);
  const passportMissing = [!cat.passportComplete && "marked complete", count(cat.passportFile) < 1 && "passport pages uploaded"].filter(Boolean);
  const chipMissing = [!isChip(cat.microchipNumber) && "the microchip number", !has(cat.microchipImplantDate) && "the implant date"].filter(Boolean);

  return [
    { key: "passport", label: "Final passport", done: passportMissing.length === 0, detail: passportMissing.length ? `Not yet: ${passportMissing.join(", ")}.` : "", where: "cat" },
    { key: "vaccinations", label: "Vaccinations", done: missingVaccines.length === 0, detail: missingVaccines.length ? `Dates missing: ${missingVaccines.join(", ")}.` : "", where: "cat" },
    { key: "microchip", label: "Microchip", done: chipMissing.length === 0, detail: chipMissing.length ? `Missing: ${chipMissing.join(" and ")}.` : "", where: "cat" },
    { key: "medical", label: "Medical records", done: count(cat.medicalDocuments) >= 1, detail: count(cat.medicalDocuments) >= 1 ? "" : "No vet report is uploaded yet.", where: "cat" },
    {
      key: "list",
      label: "Going-home list",
      done: [LIST_STATUS.RESCUER_CONFIRMED, LIST_STATUS.SENT].includes(row?.listStatus),
      detail: [LIST_STATUS.RESCUER_CONFIRMED, LIST_STATUS.SENT].includes(row?.listStatus) ? "" : "Not confirmed yet.",
      where: "list",
    },
    { key: "crate", label: "Crate training started", done: Boolean(row?.crateStartedAt), detail: row?.crateStartedAt ? "" : "Not started yet.", where: "crate" },
  ];
}

export const missingItems = (items) => items.filter((item) => !item.done);

// The due date of the checklist, "YYYY-MM-DD", 2 weeks before the flight. null when the flight date is not set.
export function dueDateOf(travelDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(travelDate ?? ""));

  if (!match) return null;

  const due = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) - CHECKLIST_DUE_DAYS_BEFORE_FLIGHT * DAY_MS);

  return due.toISOString().slice(0, 10);
}

// Reminders go out 7 days, 3 days and on the day the checklist is due. After the due date Mia is told once, and the
// rescuer is reminded every 3 days up to 3 more times. There is at most one reminder a day. Answers what to do now:
// [] or one of "firstNotice", "remind", "flagMia" (the flag comes with a reminder, so both can be returned).
export const REMINDER_DAYS_BEFORE_DUE = [7, 3, 0];
const MAX_OVERDUE_REMINDERS = 3;

export function planReminders({ row, items, travelDate, now = Date.now() }) {
  if (missingItems(items).length === 0) return [];

  const actions = [];

  if (!row.firstNoticeAt) actions.push("firstNotice");

  const due = dueDateOf(travelDate);

  if (!due) return actions;

  // Whole days: on the due day itself it is 0, and the checklist is late only from the day after.
  const daysToDue = Math.round((Date.parse(`${due}T00:00:00Z`) - Math.floor(now / DAY_MS) * DAY_MS) / DAY_MS);
  const last = row.lastReminderAt ? Date.parse(row.lastReminderAt) : 0;
  const oneDayPassed = !last || now - last >= DAY_MS;
  const before = REMINDER_DAYS_BEFORE_DUE.length;

  if (row.remindersSent < before) {
    if (daysToDue <= REMINDER_DAYS_BEFORE_DUE[row.remindersSent] && oneDayPassed) actions.push("remind");
  } else if (daysToDue < 0 && row.remindersSent < before + MAX_OVERDUE_REMINDERS && now - last >= 3 * DAY_MS) {
    actions.push("remind");
  }

  if (daysToDue < 0 && !row.flaggedAt) actions.push("flagMia");

  return actions;
}
