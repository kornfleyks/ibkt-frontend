import {
  FLIGHT_KIND_LABEL,
  FLIGHT_STATUS,
  PARTIES,
  BRINGER_LABEL,
  MINISTRY_WINDOW_DAYS,
  MINISTRY_DEADLINE_HOURS,
  DATE_CHASE_EVERY_DAYS,
  DATE_CHASE_MAX,
  FLIGHT_FIELDS_MAX,
} from "../../src/constants/flights.js";
import { TRAVEL_STATUS_OPTIONS } from "../../src/constants/statuses/travelStatuses.js";
import { InputError } from "../database/boardRecords.js";
import { isYoungerThan } from "../../src/utils/catAge.js";

// The rules of flights (docs/flights.md), kept free of the database so they are easy to test.

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TRAVEL = TRAVEL_STATUS_OPTIONS.STATUS;

const text = (value, max, label) => {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") throw new InputError(`${label} must be text.`);

  const trimmed = value.trim();

  if (trimmed.length > max) throw new InputError(`${label} is too long (at most ${max} characters).`);

  return trimmed || null;
};

function dateOnly(value, label) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !DATE_PATTERN.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) throw new InputError(`${label} must be a date (YYYY-MM-DD).`);

  return value;
}

function webAddress(value) {
  const trimmed = text(value, FLIGHT_FIELDS_MAX.url, "The tracker link");

  if (!trimmed) return null;

  let url;

  try {
    url = new URL(trimmed);
  } catch {
    throw new InputError("The tracker link must be a web address starting with https://.");
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") throw new InputError("The tracker link must be a web address starting with https://.");

  return url.toString();
}

// The editable fields of a flight, cleaned. `partial` is true for a change (only the keys given are checked and returned).
export function cleanFlightInput(input, { partial = false } = {}) {
  const body = input ?? {};
  const out = {};
  const given = (key) => Object.prototype.hasOwnProperty.call(body, key);

  if (!partial || given("kind")) {
    if (!FLIGHT_KIND_LABEL[body.kind]) throw new InputError("Choose consolidated cargo or ad hoc.");
    out.kind = body.kind;
  }

  if (!partial || given("name")) {
    const name = text(body.name, FLIGHT_FIELDS_MAX.name, "The name");

    if (!name) throw new InputError("Give the flight a name.");
    out.name = name;
  }

  if (given("flightDate")) out.flightDate = dateOnly(body.flightDate, "The flight date");
  if (given("arrivalDate")) out.arrivalDate = dateOnly(body.arrivalDate, "The arrival date");
  if (given("agent")) out.agent = text(body.agent, FLIGHT_FIELDS_MAX.agent, "The agent");
  if (given("flightNumber")) out.flightNumber = text(body.flightNumber, FLIGHT_FIELDS_MAX.flightNumber, "The flight number");
  if (given("departureAirport")) out.departureAirport = text(body.departureAirport, FLIGHT_FIELDS_MAX.airport, "The departure airport");
  if (given("arrivalAirport")) out.arrivalAirport = text(body.arrivalAirport, FLIGHT_FIELDS_MAX.airport, "The arrival airport");
  if (given("trackerUrl")) out.trackerUrl = webAddress(body.trackerUrl);
  if (given("notes")) out.notes = text(body.notes, FLIGHT_FIELDS_MAX.notes, "The notes");

  return out;
}

// The arrival date cannot be before the flight date (the same rule as the Travel tab).
export function checkDates(flight) {
  if (flight.flightDate && flight.arrivalDate && flight.arrivalDate < flight.flightDate) throw new InputError("The arrival date cannot be before the flight date.");
}

// The Travel record fields a flight sets on the application of each of its cats.
export function travelValuesOf(flight) {
  return {
    travelDate: flight.flightDate ?? null,
    arrivalDate: flight.arrivalDate ?? null,
    flightNumber: flight.flightNumber ?? null,
    departureAirport: flight.departureAirport ?? null,
    arrivalAirport: flight.arrivalAirport ?? null,
  };
}

// The Travel status a flight status sets, or null when it leaves the status alone. Booked is Ready, departed In Transit,
// landed Completed (which also starts the fee follow-up of a signed contract). A cancelled flight is not Cancelled for the
// cat: the cat waits for another flight, so Mia decides.
export function travelStatusFor(flightStatus) {
  if (flightStatus === FLIGHT_STATUS.BOOKED) return TRAVEL.READY;
  if (flightStatus === FLIGHT_STATUS.DEPARTED) return TRAVEL.IN_TRANSIT;
  if (flightStatus === FLIGHT_STATUS.LANDED) return TRAVEL.COMPLETED;

  return null;
}

// The flight statuses that can follow each one, in order: a flight moves forward, and can be cancelled until it departs.
const NEXT = {
  planning: ["dates_sent", "booked", "cancelled"],
  dates_sent: ["dates_sent", "booked", "cancelled"],
  booked: ["departed", "cancelled"],
  departed: ["landed"],
  landed: [],
  cancelled: [],
};

export const canMoveTo = (from, to) => (NEXT[from] ?? []).includes(to);

// ---- the proposed date

// Where one cat stands on the proposed date. `confirmations` are the rows of the cat: [{ party, sentAt, answer }].
// "not_sent" nobody was asked yet, "asked" somebody has not answered, "confirmed" every person asked said yes, "declined" somebody said no.
export function proposalState(confirmations) {
  const asked = (confirmations ?? []).filter((row) => row.sentAt);

  if (asked.length === 0) return "not_sent";
  if (asked.some((row) => row.answer === "no")) return "declined";
  if (asked.every((row) => row.answer === "yes")) return "confirmed";

  return "asked";
}

// Chasing an unanswered date: a reminder every 2 days, at most 3, then the Case Owner and Mia are told once. `link` is a
// waiting link: { createdAt, lastReminderAt, remindersSent, escalatedAt }. Returns "remind", "escalate" or null.
export function planDateChase(link, now = Date.now()) {
  const lastAt = new Date(link.lastReminderAt ?? link.createdAt).getTime();

  if ((now - lastAt) / DAY_MS < DATE_CHASE_EVERY_DAYS) return null;
  if (link.remindersSent < DATE_CHASE_MAX) return "remind";

  return link.escalatedAt ? null : "escalate";
}

// ---- the rescuer's countdown

// Whole days from `now` to the flight date (0 on the day, negative after). null without a date.
export function daysToFlight(flightDate, now = Date.now()) {
  if (!DATE_PATTERN.test(String(flightDate ?? "").slice(0, 10))) return null;

  return Math.round((Date.parse(`${String(flightDate).slice(0, 10)}T00:00:00Z`) - Math.floor(now / DAY_MS) * DAY_MS) / DAY_MS);
}

// The ministry check is done from 1 week to 48 hours before the flight. { opensOn, dueBy, state }, state one of
// "unknown" (no flight date), "not_open", "open", "overdue" or "done".
export function ministryWindow(flightDate, checkedAt, now = Date.now()) {
  const days = daysToFlight(flightDate, now);

  if (days === null) return { opensOn: null, dueBy: null, state: checkedAt ? "done" : "unknown" };

  const flight = Date.parse(`${String(flightDate).slice(0, 10)}T00:00:00Z`);
  const opensOn = new Date(flight - MINISTRY_WINDOW_DAYS * DAY_MS).toISOString().slice(0, 10);
  const dueBy = new Date(flight - (MINISTRY_DEADLINE_HOURS / 24) * DAY_MS).toISOString().slice(0, 10);

  if (checkedAt) return { opensOn, dueBy, state: "done" };
  if (days > MINISTRY_WINDOW_DAYS) return { opensOn, dueBy, state: "not_open" };
  if (days < MINISTRY_DEADLINE_HOURS / 24) return { opensOn, dueBy, state: "overdue" };

  return { opensOn, dueBy, state: "open" };
}

// The countdown items of a cat, in the order shown: [{ key, label, done, required, detail }]. `passportDone` comes from the
// going-home checklist, so the passport is never typed twice.
export function countdownItems({ prep, passportDone, flightDate, now = Date.now() }) {
  const ministry = ministryWindow(flightDate, prep?.ministryCheckedAt, now);
  const ministryDetail = {
    done: "",
    unknown: "Opens when the flight date is set.",
    not_open: `Opens on ${ministry.opensOn}, a week before the flight.`,
    open: `Do it by ${ministry.dueBy}, 48 hours before the flight.`,
    overdue: `It was due by ${ministry.dueBy}.`,
  }[ministry.state];

  return [
    { key: "passport", label: "Passport done", done: Boolean(passportDone), required: true, detail: passportDone ? "" : "Finish the passport on the cat's page." },
    { key: "vet", label: "Vet check before travel", done: Boolean(prep?.vetCheck), required: false, detail: prep?.vetCheck === "skipped" ? "Skipped." : prep?.vetCheck ? "" : "Optional." },
    { key: "crate", label: "Crate delivered", done: Boolean(prep?.crateDeliveredAt), required: true, detail: prep?.crateDeliveredAt ? "" : "Tell us when the crate has arrived." },
    { key: "ministry", label: "Ministry check", done: ministry.state === "done", required: true, detail: ministryDetail, state: ministry.state },
    { key: "notSedated", label: "Cat is not sedated", done: Boolean(prep?.notSedatedAt), required: true, detail: prep?.notSedatedAt ? "" : "Confirm that the cat has not been sedated for the flight." },
    { key: "bringer", label: "Who brings the cat", done: Boolean(prep?.bringer), required: true, detail: prep?.bringer ? BRINGER_LABEL[prep.bringer] : "Choose the rescuer, the foster or the agent." },
  ];
}

export const missingCountdown = (items) => items.filter((item) => item.required && !item.done);

// ---- who may fly

// A cat under six months old cannot be put on a flight (client answer of 10 Dec 2026).
export const MIN_FLIGHT_AGE_MONTHS = 6;

// True only when the date of birth is known and the cat is under the minimum age. A cat with no date of birth is not blocked,
// because the listing check already requires a date of birth before a cat is ready for a home.
export const isTooYoungToFly = (dateOfBirth, now = Date.now()) => isYoungerThan(dateOfBirth, MIN_FLIGHT_AGE_MONTHS, now);

// What the countdown job does now for one cat: [] or some of "remind", "flagMia". Reminders go out when the flight is 7, 4
// and 2 days away and something is missing, at most one a day. When the flight is closer than 2 days and something is still
// missing, Mia and the Case Owner are told once.
export const COUNTDOWN_REMINDER_DAYS = [7, 4, 2];

export function planCountdown({ prep, items, flightDate, now = Date.now() }) {
  const missing = missingCountdown(items);

  if (missing.length === 0) return [];

  const days = daysToFlight(flightDate, now);

  if (days === null || days < 0) return [];

  const actions = [];
  const sent = prep?.remindersSent ?? 0;
  const last = prep?.lastReminderAt ? Date.parse(prep.lastReminderAt) : 0;
  const oneDayPassed = !last || now - last >= DAY_MS;

  if (sent < COUNTDOWN_REMINDER_DAYS.length && days <= COUNTDOWN_REMINDER_DAYS[sent] && oneDayPassed) actions.push("remind");
  if (days < MINISTRY_DEADLINE_HOURS / 24 && !prep?.flaggedAt) actions.push("flagMia");

  return actions;
}
