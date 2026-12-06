import { FLIGHT_STATUS, PARTIES, PARTY_LABEL, DATE_CHASE_EVERY_DAYS } from "../../src/constants/flights.js";
import { isDatabaseEnabled } from "../database/db.js";
import { isDatabaseBoard } from "../database/switches.js";
import { getApplication } from "../applications.js";
import { getCat } from "../cats.js";
import { waitingLinks, replaceCode, recordReminder, markEscalated, markUsed } from "../applicantLinks/store.js";
import { notifyApplication } from "../applicantFlow/common.js";
import { appLink } from "../mail/rescuerEmails.js";
import { sendFlightEmail } from "../mail/flightEmails.js";
import { loadDetails, cardOf } from "./view.js";
import { planDateChase, planCountdown, missingCountdown, daysToFlight } from "./rules.js";
import * as store from "./store.js";

// The chasing of flights (client brief, 30 Nov 2026, section 5; docs/flights.md). Every 6 hours:
//   - a proposed date nobody answered gets a reminder with a new link every 2 days, at most 3, and then the Case Owner and Mia
//     are told once (planDateChase in rules.js);
//   - a cat on a flight whose countdown is not finished gets its Rescue Partner reminded 7, 4 and 2 days before the flight,
//     and Mia and the Case Owner are told once when the flight is less than 2 days away (planCountdown in rules.js).
// Each step is claimed in the database first (the reminder counts), so a restart or two servers never send twice. The timing
// is not in the brief: it follows the other chasers.

const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_CHECK_DELAY_MS = 6 * 60 * 1000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const WATCHED = [FLIGHT_STATUS.PLANNING, FLIGHT_STATUS.DATES_SENT, FLIGHT_STATUS.BOOKED];

// ---- unanswered dates

// Whether the link's person still has to answer: { waiting, flight?, group?, party? }. A link whose date changed, whose cat left
// the flight or who answered already is closed and never chased.
async function stillWaitingForDate(link) {
  const party = PARTIES[(link.refereeSlot ?? 0) - 1];
  const row = link.catId ? await store.getFlightCat(link.catId) : null;

  if (!party || row?.state !== "on_flight") return { waiting: false };

  const flight = await store.getFlight(row.flightId);

  if (!WATCHED.includes(flight?.status)) return { waiting: false };

  const group = party === "adopter" ? (await store.flightCatsOf(flight.id)).filter((item) => item.applicationId === row.applicationId) : [row];
  const rows = (await store.confirmationsOf(group.map((item) => item.catId))).filter((item) => item.party === party && item.flightId === flight.id);

  if (rows.length === 0 || rows.some((item) => item.answer)) return { waiting: false };

  return { waiting: true, flight, group, party };
}

export async function chaseDates(now = Date.now()) {
  const result = { reminders: 0, escalations: 0 };
  const links = await waitingLinks({ purposes: ["flightdate"], olderThan: new Date(now - DATE_CHASE_EVERY_DAYS * DAY_MS) });

  for (const link of links) {
    try {
      const action = planDateChase(link, now);

      if (!action) continue;

      const state = await stillWaitingForDate(link);

      if (!state.waiting) {
        await markUsed(link.id);
        continue;
      }

      const application = await getApplication(link.applicationId);
      const cats = (await Promise.all(state.group.map((item) => getCat(item.catId)))).filter(Boolean);
      const names = cats.map((cat) => cat.name);

      if (action === "escalate") {
        await markEscalated(link.id);
        await notifyApplication({ application, message: `${PARTY_LABEL[state.party]} has not answered the proposed flight date ${state.flight.flightDate} for ${names.join(" and ")} after 3 reminders.`.slice(0, 255) });
        result.escalations += 1;
        continue;
      }

      // Counted before it is sent: a failed send is not tried again every 6 hours, and the next one is 2 days away.
      await recordReminder(link.id);

      const { code } = await replaceCode(link.id, "flightdate");
      const first = String(link.recipientName ?? "").trim().split(/\s+/)[0] || "there";
      const catLike = { id: cats[0].id, name: names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0], gender: names.length === 1 ? cats[0].gender : null };
      const sent = await sendFlightEmail({
        kind: "proposal",
        to: link.email,
        fields: { party: state.party, first, cat: catLike, flight: state.flight, url: appLink(`/flight-date/${encodeURIComponent(code)}`), reminder: true },
        applicationId: state.party === "adopter" ? link.applicationId : null,
        catId: cats[0].id,
      });

      if (sent.status === "sent") result.reminders += 1;
    } catch (err) {
      console.error(`Flights: chasing the date link ${link.id} failed.`, err.message);
    }
  }

  return result;
}

// ---- the countdown

export async function chaseCountdowns(now = Date.now()) {
  const result = { reminders: 0, flags: 0 };

  for (const flight of await store.listFlights()) {
    if (!WATCHED.includes(flight.status) || !flight.flightDate) continue;

    const days = daysToFlight(flight.flightDate, now);

    if (days === null || days < 0) continue;

    for (const row of await store.flightCatsOf(flight.id)) {
      try {
        const prep = await store.ensurePrep(row.catId, row.applicationId);
        const [detail] = await loadDetails(flight, [row]);

        if (!detail) continue;

        const card = cardOf({ ...detail, prep }, now);
        const actions = planCountdown({ prep, items: card.countdown, flightDate: flight.flightDate, now });

        if (actions.includes("remind") && detail.contacts.rescuer) {
          await store.recordPrepReminder(row.catId);

          const sent = await sendFlightEmail({
            kind: "countdown",
            to: detail.contacts.rescuer.email,
            fields: { first: detail.contacts.rescuer.first, cat: detail.cat, flight, days, missing: missingCountdown(card.countdown), url: appLink(`/rescuer/cats/${encodeURIComponent(row.catId)}/going-home`) },
            catId: row.catId,
          });

          if (sent.status === "sent") result.reminders += 1;
        }

        if (actions.includes("flagMia") && (await store.recordPrepFlag(row.catId))) {
          await notifyApplication({
            application: detail.application,
            message: `${detail.cat.name} flies on ${flight.flightDate} and is missing: ${missingCountdown(card.countdown).map((item) => item.label).join(", ")}.`.slice(0, 255),
          });
          result.flags += 1;
        }
      } catch (err) {
        console.error(`Flights: the countdown of cat ${row.catId} failed.`, err.message);
      }
    }
  }

  return result;
}

export async function runFlightReminders(now = Date.now()) {
  if (!isDatabaseEnabled() || !isDatabaseBoard("cats") || !isDatabaseBoard("applications")) return { dates: { reminders: 0, escalations: 0 }, countdowns: { reminders: 0, flags: 0 } };

  return { dates: await chaseDates(now), countdowns: await chaseCountdowns(now) };
}

let timer = null;

export function startFlightReminders() {
  if (timer) return;

  const run = () =>
    runFlightReminders()
      .then((result) => {
        const total = result.dates.reminders + result.dates.escalations + result.countdowns.reminders + result.countdowns.flags;

        if (total > 0) console.log(`Flights: ${result.dates.reminders} date reminder(s), ${result.dates.escalations} escalation(s), ${result.countdowns.reminders} countdown reminder(s), ${result.countdowns.flags} flag(s).`);
      })
      .catch((err) => console.error("Flight reminders failed.", err.message));

  setTimeout(run, FIRST_CHECK_DELAY_MS).unref();
  timer = setInterval(run, CHECK_INTERVAL_MS);
  timer.unref();
}
