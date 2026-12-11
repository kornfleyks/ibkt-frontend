import { ACTIVE_APPLICATIONS_STATUS_OPTIONS } from "../../src/constants/statuses/activeApplicationsStatuses.js";
import { TRAVEL_STATUS_OPTIONS } from "../../src/constants/statuses/travelStatuses.js";
import { LIST_STATUS_LABEL } from "../../src/constants/goingHome.js";
import { getCat } from "../cats.js";
import { getApplication } from "../applications.js";
import { travelStore } from "../travel/store.js";
import { ensureRow } from "./store.js";
import { checklistItems, dueDateOf, missingItems } from "./checklist.js";

// What the going-home screens and reminders need to know about a cat: its approved adoption, the flight, the checklist and
// the going-home row. docs/going-home.md.

const STAGES = ACTIVE_APPLICATIONS_STATUS_OPTIONS.ADOPTION_STAGE;
const TRAVEL = TRAVEL_STATUS_OPTIONS.STATUS;
const APPROVED = [STAGES.APPROVED_APPLICATION, STAGES.COMPLETED_APPLICATION];

// { cat, application, approved, travel, row, items, dueDate, flightClosed } or null for an unknown cat or one that is
// matched to no application. `approved` is false until the application is approved: nothing else is read then.
export async function goingHomeContext(catId) {
  const cat = await getCat(catId);

  if (!cat?.linkedAdopterId) return null;

  const application = await getApplication(cat.linkedAdopterId);

  if (!application) return null;
  if (!APPROVED.includes(application.adoptionStage)) return { cat, application, approved: false };

  const travel = await travelStore().findByApplication(application.id).catch(() => null);
  const row = await ensureRow(cat.id, application.id);

  return {
    cat,
    application,
    approved: true,
    travel,
    row,
    items: checklistItems(cat, row),
    dueDate: dueDateOf(travel?.travelDate),
    // Once the flight is over or cancelled nothing is chased any more.
    flightClosed: [TRAVEL.COMPLETED, TRAVEL.CANCELLED].includes(travel?.status),
  };
}

// The context as the screens show it (never the microchip number or the contact details of the adopter).
export function viewOf(context) {
  if (!context?.approved) return { active: false };

  const { cat, row, items, travel, dueDate } = context;

  return {
    active: true,
    catId: String(cat.id),
    catName: cat.name,
    flight: { date: travel?.travelDate ?? null, status: travel?.status ?? null },
    dueDate,
    items,
    missing: missingItems(items).length,
    crate: { startedAt: row.crateStartedAt, note: row.crateNote ?? "" },
    list: {
      status: row.listStatus,
      statusLabel: LIST_STATUS_LABEL[row.listStatus],
      answers: row.answers,
      fosterName: row.fosterName,
      fosterEmail: row.fosterEmail,
      fosterSentAt: row.fosterSentAt,
      fosterDoneAt: row.fosterDoneAt,
      rescuerConfirmedAt: row.rescuerConfirmedAt,
      sentAt: row.sentAt,
    },
    // Timed reminders and the ones sent with the button, together.
    reminders: {
      sent: row.remindersSent + (row.manualRemindersSent ?? 0),
      lastAt: [row.lastReminderAt, row.lastManualReminderAt].filter(Boolean).sort().at(-1) ?? null,
      flaggedAt: row.flaggedAt,
    },
  };
}

// A short line for the cat card of the rescuer: { active, dueDate, done, total } or { active: false }.
export function summaryOf(context) {
  if (!context?.approved) return { active: false };

  return { active: true, dueDate: context.dueDate, done: context.items.filter((item) => item.done).length, total: context.items.length };
}
