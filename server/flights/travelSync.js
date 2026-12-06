import { TRAVEL_STATUS_OPTIONS } from "../../src/constants/statuses/travelStatuses.js";
import { collectionOption } from "../../src/constants/flights.js";
import { getItemName } from "../activityLog.js";
import { logChanges, logCreated } from "../database/boardRecords.js";
import { TRAVEL_FIELDS, TABLE, BOARD_NAME } from "../travel/fields.js";
import { withRules, initialValues } from "../travel/rules.js";
import { travelStore } from "../travel/store.js";
import { travelStatusFor, travelValuesOf } from "./rules.js";

// A flight is the plan; the Travel record of each application is still the one record the Travel tab and the fee follow-up read
// (docs/flights.md). These functions copy the flight onto that record, so the two never disagree.

const COLLECTION = TRAVEL_STATUS_OPTIONS.COLLECTION_METHOD;
const TRAVEL = TRAVEL_STATUS_OPTIONS.STATUS;

// The Travel record fields for the adopter's collection choice. The choices that have no status label of their own are
// "Other", with the words in Other Collection Method.
export function collectionValuesOf(collection) {
  if (!collection?.choice) return {};

  const label = collectionOption(collection.region, collection.choice)?.label ?? collection.choice;

  if (collection.choice === "airport_same_day") return { collectionMethod: COLLECTION.AIRPORT_COLLECTION, otherCollectionMethod: null };
  if (collection.choice === "pet_taxi") return { collectionMethod: COLLECTION.PET_TAXI, otherCollectionMethod: null };

  return { collectionMethod: COLLECTION.OTHER, otherCollectionMethod: label.slice(0, 250) };
}

// Writes `values` to the application's Travel record, making it when there is none. `statusTo` moves the status forward only
// (a Completed record is never set back). Nothing is written when nothing changes. Resolves to the record.
export async function writeTravel({ application, values, statusTo = null, actor }) {
  const store = travelStore();
  const before = await store.findByApplication(application.id);

  if (!before) {
    const catId = (application.linkedCatIds ?? [])[0] ?? null;
    const name = (await getItemName(application.id).catch(() => null)) || application.name || `Application ${application.id}`;
    const start = { ...initialValues({ travelDate: values.travelDate }), ...(statusTo ? { status: statusTo } : {}) };
    const record = await store.createTravel({ name: `${name} - Travel`, values: withRules({}, { ...start, ...values }), applicationId: application.id, catId });

    logCreated({ actor, table: TABLE, boardName: BOARD_NAME, record, raw: { applicationId: application.id, source: "flight" } });

    return record;
  }

  const changes = { ...values };

  if (statusTo && before.status !== TRAVEL.COMPLETED && before.status !== statusTo) changes.status = statusTo;

  // Only what differs.
  for (const key of Object.keys(changes)) {
    if ((before[key] ?? null) === (changes[key] ?? null)) delete changes[key];
  }

  if (Object.keys(changes).length === 0) return before;

  const ruled = withRules(before, changes);
  const result = await store.updateTravel(before.id, ruled);

  if (result) logChanges({ actor, table: TABLE, boardName: BOARD_NAME, fields: TRAVEL_FIELDS, before, after: result.after, keys: Object.keys(ruled) });

  return result?.after ?? before;
}

// Copies a flight (and its status) onto the Travel record of one application.
export function syncFlightToTravel({ application, flight, collection, actor }) {
  return writeTravel({
    application,
    values: { ...travelValuesOf(flight), ...collectionValuesOf(collection) },
    statusTo: travelStatusFor(flight.status),
    actor,
  });
}
