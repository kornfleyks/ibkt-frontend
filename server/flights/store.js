import { query, transaction } from "../database/db.js";

// The tables of flights (scripts/databaseSchema.js, docs/flights.md): flights, flight_cats, flight_confirmations,
// travel_collection and travel_prep. App-only: never sent to Monday.

const iso = (value) => (value ? new Date(value).toISOString() : null);
const day = (value) => (value ? new Date(value).toISOString().slice(0, 10) : null);
const idOrNull = (value) => (value === null || value === undefined ? null : String(value));

// ---- flights

function toFlight(row) {
  return {
    id: String(row.id),
    kind: row.kind,
    name: row.name,
    flightDate: day(row.flight_date),
    arrivalDate: day(row.arrival_date),
    agent: row.agent ?? "",
    flightNumber: row.flight_number ?? "",
    departureAirport: row.departure_airport ?? "",
    arrivalAirport: row.arrival_airport ?? "",
    trackerUrl: row.tracker_url ?? "",
    notes: row.notes ?? "",
    status: row.status,
    createdByName: row.created_by_name,
    datesSentAt: iso(row.dates_sent_at),
    bookedAt: iso(row.booked_at),
    departedAt: iso(row.departed_at),
    landedAt: iso(row.landed_at),
    createdAt: iso(row.created_at),
  };
}

export async function insertFlight(clean, by) {
  const { rows } = await query(
    `insert into flights (kind, name, flight_date, arrival_date, agent, flight_number, departure_airport, arrival_airport, tracker_url, notes, created_by_id, created_by_name)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) returning *`,
    [
      clean.kind,
      clean.name,
      clean.flightDate ?? null,
      clean.arrivalDate ?? null,
      clean.agent ?? null,
      clean.flightNumber ?? null,
      clean.departureAirport ?? null,
      clean.arrivalAirport ?? null,
      clean.trackerUrl ?? null,
      clean.notes ?? null,
      by?.id ? String(by.id) : null,
      by?.name ?? null,
    ],
  );

  return toFlight(rows[0]);
}

export async function getFlight(id) {
  const { rows } = await query("select * from flights where id = $1", [Number(id)]);

  return rows[0] ? toFlight(rows[0]) : null;
}

// Newest flight date first, flights with no date at the top (they are being planned).
export async function listFlights() {
  const { rows } = await query("select * from flights order by flight_date desc nulls first, id desc");

  return rows.map(toFlight);
}

const FLIGHT_COLUMNS = {
  kind: "kind",
  name: "name",
  flightDate: "flight_date",
  arrivalDate: "arrival_date",
  agent: "agent",
  flightNumber: "flight_number",
  departureAirport: "departure_airport",
  arrivalAirport: "arrival_airport",
  trackerUrl: "tracker_url",
  notes: "notes",
};

// Writes the cleaned fields given. Resolves to the flight.
export async function updateFlight(id, clean) {
  const keys = Object.keys(clean).filter((key) => FLIGHT_COLUMNS[key]);

  if (keys.length > 0) {
    const sets = keys.map((key, index) => `${FLIGHT_COLUMNS[key]} = $${index + 2}`).join(", ");

    await query(`update flights set ${sets}, updated_at = now() where id = $1`, [Number(id), ...keys.map((key) => clean[key])]);
  }

  return getFlight(id);
}

const STATUS_STAMP = { dates_sent: "dates_sent_at", booked: "booked_at", departed: "departed_at", landed: "landed_at" };

// Moves the status. A claim: true for the one call that moved it from `from`, so a double click does it once.
export async function moveStatus(id, from, to) {
  const stamp = STATUS_STAMP[to];
  const { rowCount } = await query(`update flights set status = $3${stamp ? `, ${stamp} = now()` : ""}, updated_at = now() where id = $1 and status = $2`, [Number(id), from, to]);

  return rowCount === 1;
}

// ---- the cats of a flight

function toFlightCat(row) {
  return {
    catId: String(row.cat_id),
    applicationId: String(row.application_id),
    flightId: idOrNull(row.flight_id),
    state: row.state,
    waitingReason: row.waiting_reason,
    waitingSince: iso(row.waiting_since),
    guideSentAt: iso(row.guide_sent_at),
    briefingSentAt: iso(row.briefing_sent_at),
    dropoffAt: iso(row.dropoff_at),
    dropoffBy: row.dropoff_by,
    detailsSentAt: iso(row.details_sent_at),
    departedSentAt: iso(row.departed_sent_at),
    landedSentAt: iso(row.landed_sent_at),
  };
}

export async function getFlightCat(catId) {
  const { rows } = await query("select * from flight_cats where cat_id = $1", [Number(catId)]);

  return rows[0] ? toFlightCat(rows[0]) : null;
}

export async function flightCatsOf(flightId) {
  const { rows } = await query("select * from flight_cats where flight_id = $1 and state = 'on_flight' order by created_at, cat_id", [Number(flightId)]);

  return rows.map(toFlightCat);
}

export async function waitingCats() {
  const { rows } = await query("select * from flight_cats where state = 'waiting' order by waiting_since, cat_id");

  return rows.map(toFlightCat);
}

export async function catsOfApplication(applicationId) {
  const { rows } = await query("select * from flight_cats where application_id = $1", [Number(applicationId)]);

  return rows.map(toFlightCat);
}

// Puts a cat on a flight. It starts clean: the answers about an earlier flight and the flight day stamps are cleared. Cats are
// added through here only when the cat is not on a flight or waits for one.
export async function putOnFlight({ catId, applicationId, flightId }) {
  return transaction(async (run) => {
    await run("delete from flight_confirmations where cat_id = $1", [Number(catId)]);
    await run(
      `insert into flight_cats (cat_id, application_id, flight_id, state) values ($1, $2, $3, 'on_flight')
       on conflict (cat_id) do update set application_id = excluded.application_id, flight_id = excluded.flight_id, state = 'on_flight',
         waiting_reason = null, waiting_since = null, guide_sent_at = null, briefing_sent_at = null, dropoff_at = null, dropoff_by = null,
         details_sent_at = null, departed_sent_at = null, landed_sent_at = null, updated_at = now()`,
      [Number(catId), Number(applicationId), Number(flightId)],
    );
  });
}

// Takes a cat off its flight: it leaves the flight and waits for a later one (somebody said no), or is removed for good.
export async function takeOff(catId, { wait, reason = null }) {
  await transaction(async (run) => {
    await run("delete from flight_confirmations where cat_id = $1", [Number(catId)]);

    if (wait) {
      await run("update flight_cats set flight_id = null, state = 'waiting', waiting_reason = $2, waiting_since = now(), updated_at = now() where cat_id = $1", [Number(catId), reason]);
    } else {
      await run("delete from flight_cats where cat_id = $1", [Number(catId)]);
    }
  });
}

// Stamps a flight day step for a cat. A claim: true for the one call that did it. `column` is one of the stamps below.
const STAMPS = new Set(["guide_sent_at", "briefing_sent_at", "details_sent_at", "departed_sent_at", "landed_sent_at"]);

export async function claimStamp(catId, column) {
  if (!STAMPS.has(column)) throw new Error(`Unknown stamp ${column}.`);

  const { rowCount } = await query(`update flight_cats set ${column} = now(), updated_at = now() where cat_id = $1 and ${column} is null`, [Number(catId)]);

  return rowCount === 1;
}

// Gives a claim back when the email did not go.
export async function releaseStamp(catId, column) {
  if (!STAMPS.has(column)) throw new Error(`Unknown stamp ${column}.`);

  await query(`update flight_cats set ${column} = null where cat_id = $1`, [Number(catId)]);
}

// The cat was handed over. A claim: true for the one call that did it.
export async function claimDropoff(catId, by) {
  const { rowCount } = await query("update flight_cats set dropoff_at = now(), dropoff_by = $2, updated_at = now() where cat_id = $1 and dropoff_at is null", [Number(catId), by]);

  return rowCount === 1;
}

// ---- the proposed date

function toConfirmation(row) {
  return {
    catId: String(row.cat_id),
    party: row.party,
    flightId: String(row.flight_id),
    email: row.email,
    name: row.name,
    sentAt: iso(row.sent_at),
    answer: row.answer,
    answeredAt: iso(row.answered_at),
  };
}

// The date was emailed to a person: their row is made (or made again, with no answer).
export async function recordAsked({ catId, party, flightId, email, name }) {
  await query(
    `insert into flight_confirmations (cat_id, party, flight_id, email, name, sent_at) values ($1, $2, $3, $4, $5, now())
     on conflict (cat_id, party) do update set flight_id = excluded.flight_id, email = excluded.email, name = excluded.name, sent_at = now(), answer = null, answered_at = null`,
    [Number(catId), party, Number(flightId), email, name],
  );
}

// The answer of a person. A claim: true for the one call that answered, so a link answers once.
export async function recordAnswer({ catId, party, flightId, answer }) {
  const { rowCount } = await query(
    "update flight_confirmations set answer = $4, answered_at = now() where cat_id = $1 and party = $2 and flight_id = $3 and answer is null",
    [Number(catId), party, Number(flightId), answer],
  );

  return rowCount === 1;
}

export async function confirmationsOf(catIds) {
  if (catIds.length === 0) return [];

  const { rows } = await query("select * from flight_confirmations where cat_id = any($1)", [catIds.map(Number)]);

  return rows.map(toConfirmation);
}

// The answers about a flight date are cleared (the date changed), so everyone is asked again.
export async function clearConfirmations(catId) {
  await query("delete from flight_confirmations where cat_id = $1", [Number(catId)]);
}

// ---- the collection choice

function toCollection(row) {
  return { applicationId: String(row.application_id), region: row.region, choice: row.choice, note: row.note ?? "", sentAt: iso(row.sent_at), answeredAt: iso(row.answered_at) };
}

export async function getCollection(applicationId) {
  const { rows } = await query("select * from travel_collection where application_id = $1", [Number(applicationId)]);

  return rows[0] ? toCollection(rows[0]) : null;
}

export async function collectionsOf(applicationIds) {
  if (applicationIds.length === 0) return [];

  const { rows } = await query("select * from travel_collection where application_id = any($1)", [applicationIds.map(Number)]);

  return rows.map(toCollection);
}

// The form was sent for a region. A new send for another region clears the earlier choice.
export async function recordCollectionSent(applicationId, region) {
  await query(
    `insert into travel_collection (application_id, region, sent_at) values ($1, $2, now())
     on conflict (application_id) do update set sent_at = now(), updated_at = now(),
       choice = case when travel_collection.region = excluded.region then travel_collection.choice else null end,
       answered_at = case when travel_collection.region = excluded.region then travel_collection.answered_at else null end,
       region = excluded.region`,
    [Number(applicationId), region],
  );
}

// The adopter's answer, or staff typing it for them. Needs a row (the region is part of it).
export async function saveCollectionChoice(applicationId, { choice, note }) {
  const { rowCount } = await query("update travel_collection set choice = $2, note = $3, answered_at = now(), updated_at = now() where application_id = $1", [Number(applicationId), choice, note || null]);

  return rowCount === 1;
}

// Staff type the answer for an adopter who has not been sent the form yet.
export async function setCollection(applicationId, { region, choice, note }) {
  await query(
    `insert into travel_collection (application_id, region, choice, note, answered_at) values ($1, $2, $3, $4, now())
     on conflict (application_id) do update set region = excluded.region, choice = excluded.choice, note = excluded.note, answered_at = now(), updated_at = now()`,
    [Number(applicationId), region, choice, note || null],
  );
}

// ---- the rescuer's countdown

function toPrep(row) {
  return {
    catId: String(row.cat_id),
    applicationId: String(row.application_id),
    vetCheck: row.vet_check,
    vetCheckAt: iso(row.vet_check_at),
    crateDeliveredAt: iso(row.crate_delivered_at),
    ministryCheckedAt: iso(row.ministry_checked_at),
    notSedatedAt: iso(row.not_sedated_at),
    bringer: row.bringer,
    remindersSent: row.reminders_sent,
    lastReminderAt: iso(row.last_reminder_at),
    flaggedAt: iso(row.flagged_at),
  };
}

export async function ensurePrep(catId, applicationId) {
  const { rows } = await query(
    `insert into travel_prep (cat_id, application_id) values ($1, $2)
     on conflict (cat_id) do update set application_id = excluded.application_id
     returning *`,
    [Number(catId), Number(applicationId)],
  );

  return toPrep(rows[0]);
}

export async function getPrep(catId) {
  const { rows } = await query("select * from travel_prep where cat_id = $1", [Number(catId)]);

  return rows[0] ? toPrep(rows[0]) : null;
}

export async function prepsOf(catIds) {
  if (catIds.length === 0) return [];

  const { rows } = await query("select * from travel_prep where cat_id = any($1)", [catIds.map(Number)]);

  return rows.map(toPrep);
}

const PREP_STEPS = {
  vet: "vet_check = $2, vet_check_at = now()",
  crate: "crate_delivered_at = coalesce(crate_delivered_at, now())",
  ministry: "ministry_checked_at = coalesce(ministry_checked_at, now())",
  notSedated: "not_sedated_at = coalesce(not_sedated_at, now())",
  bringer: "bringer = $2",
};

// One step of the countdown. `value` is the vet check ("done" or "skipped") or the bringer; the others take none.
export async function setPrepStep(catId, step, value = null) {
  if (!PREP_STEPS[step]) throw new Error(`Unknown countdown step ${step}.`);

  const params = [Number(catId)];

  if (step === "vet" || step === "bringer") params.push(value);

  await query(`update travel_prep set ${PREP_STEPS[step]}, updated_at = now() where cat_id = $1`, params);
}

// A step undone (the rescuer pressed it by mistake).
export async function clearPrepStep(catId, step) {
  const columns = { vet: "vet_check = null, vet_check_at = null", crate: "crate_delivered_at = null", ministry: "ministry_checked_at = null", notSedated: "not_sedated_at = null", bringer: "bringer = null" };

  if (!columns[step]) throw new Error(`Unknown countdown step ${step}.`);

  await query(`update travel_prep set ${columns[step]}, updated_at = now() where cat_id = $1`, [Number(catId)]);
}

export async function recordPrepReminder(catId) {
  await query("update travel_prep set reminders_sent = reminders_sent + 1, last_reminder_at = now() where cat_id = $1", [Number(catId)]);
}

export async function recordPrepFlag(catId) {
  const { rowCount } = await query("update travel_prep set flagged_at = now() where cat_id = $1 and flagged_at is null", [Number(catId)]);

  return rowCount === 1;
}

// A new flight starts the countdown again: the reminders and the flag are cleared, the steps done stay done.
export async function resetPrepReminders(catId) {
  await query("update travel_prep set reminders_sent = 0, last_reminder_at = null, flagged_at = null where cat_id = $1", [Number(catId)]);
}
