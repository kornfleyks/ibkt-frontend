import { ACTIVE_APPLICATIONS_STATUS_OPTIONS } from "../../src/constants/statuses/activeApplicationsStatuses.js";
import { CATS_STATUS_OPTIONS } from "../../src/constants/statuses/catsStatuses.js";
import { PARTIES, PARTY_LABEL, collectionOption, FLIGHT_STATUS_LABEL, FLIGHT_KIND_LABEL } from "../../src/constants/flights.js";
import { getApplication } from "../applications.js";
import { getCat, listCats } from "../cats.js";
import { travelStore } from "../travel/store.js";
import { checklistItems } from "../goingHome/checklist.js";
import { getRow } from "../goingHome/store.js";
import { contactsOf } from "./people.js";
import { countdownItems, missingCountdown, proposalState, daysToFlight } from "./rules.js";
import { gapsOf, exportRow } from "./export.js";
import * as store from "./store.js";

// What the flight screens show (docs/flights.md). Staff only: nothing here goes to a Rescue Partner, a foster or an adopter.

const STAGES = ACTIVE_APPLICATIONS_STATUS_OPTIONS.ADOPTION_STAGE;
const CAT_STATUS = CATS_STATUS_OPTIONS.STATUS;

// Cats that can go on a flight: their application is Approved (not yet Completed) and they are not on a flight.
export async function eligibleCats() {
  const waiting = new Set((await store.waitingCats()).map((row) => row.catId));
  const all = (await listCats()).filter((cat) => cat.linkedAdopterId && [CAT_STATUS.RESERVED, CAT_STATUS.ADOPTED].includes(cat.status));
  const applications = new Map();
  const out = [];

  for (const cat of all) {
    const flightCat = await store.getFlightCat(cat.id);

    if (flightCat?.state === "on_flight") continue;

    if (!applications.has(cat.linkedAdopterId)) applications.set(cat.linkedAdopterId, await getApplication(cat.linkedAdopterId).catch(() => null));

    const application = applications.get(cat.linkedAdopterId);

    if (application?.adoptionStage !== STAGES.APPROVED_APPLICATION) continue;

    out.push({ catId: String(cat.id), catName: cat.name, catCode: cat.catCode ?? "", applicationId: String(application.id), adopterName: application.name, waiting: waiting.has(String(cat.id)) });
  }

  return out.sort((a, b) => a.adopterName.localeCompare(b.adopterName) || a.catName.localeCompare(b.catName));
}

// The records of each cat on a flight: [{ flight, cat, application, travel, goingHome, prep, collection, confirmations, contacts, flightCat }].
export async function loadDetails(flight, flightCats) {
  const catIds = flightCats.map((row) => row.catId);
  const [confirmations, preps] = await Promise.all([store.confirmationsOf(catIds), store.prepsOf(catIds)]);
  const collections = await store.collectionsOf([...new Set(flightCats.map((row) => row.applicationId))]);
  const applications = new Map();
  const travels = new Map();
  const details = [];

  for (const flightCat of flightCats) {
    const cat = await getCat(flightCat.catId);

    if (!cat) continue;

    if (!applications.has(flightCat.applicationId)) {
      applications.set(flightCat.applicationId, await getApplication(flightCat.applicationId));
      travels.set(flightCat.applicationId, await travelStore().findByApplication(flightCat.applicationId).catch(() => null));
    }

    const application = applications.get(flightCat.applicationId);
    const collection = collections.find((row) => row.applicationId === flightCat.applicationId) ?? null;

    details.push({
      flight,
      flightCat,
      cat,
      application,
      travel: travels.get(flightCat.applicationId),
      goingHome: await getRow(cat.id),
      prep: preps.find((row) => row.catId === flightCat.catId) ?? null,
      collection,
      collectionLabel: collection?.choice ? (collectionOption(collection.region, collection.choice)?.label ?? collection.choice) : null,
      confirmations: confirmations.filter((row) => row.catId === flightCat.catId),
      contacts: await contactsOf(cat, application),
    });
  }

  return details;
}

// One cat as the flight screen shows it.
export function cardOf(details, now = Date.now()) {
  const { flight, flightCat, cat, application, travel, goingHome, prep, collection, collectionLabel, confirmations, contacts } = details;
  const passportDone = checklistItems(cat, goingHome).find((item) => item.key === "passport")?.done ?? false;
  const items = countdownItems({ prep, passportDone, flightDate: flight.flightDate, now });

  return {
    catId: String(cat.id),
    catName: cat.name,
    catCode: cat.catCode ?? "",
    applicationId: String(application.id),
    adopterName: application.name,
    proposal: proposalState(confirmations),
    parties: PARTIES.map((party) => {
      const row = confirmations.find((item) => item.party === party);

      return { party, label: PARTY_LABEL[party], hasEmail: Boolean(contacts[party]), sentAt: row?.sentAt ?? null, answer: row?.answer ?? null, answeredAt: row?.answeredAt ?? null };
    }),
    collection: collection ? { region: collection.region, choice: collection.choice, label: collectionLabel, note: collection.note, sentAt: collection.sentAt, answeredAt: collection.answeredAt } : null,
    countdown: items,
    missingCountdown: missingCountdown(items).map((item) => item.label),
    ready: missingCountdown(items).length === 0,
    bringer: prep?.bringer ?? null,
    dropoffAt: flightCat.dropoffAt,
    stamps: { guide: flightCat.guideSentAt, details: flightCat.detailsSentAt, briefing: flightCat.briefingSentAt, departed: flightCat.departedSentAt, landed: flightCat.landedSentAt },
    gaps: gapsOf(details),
    crate: { size: travel?.crateSize ?? "", weight: travel?.crateWeight ?? null, unit: travel?.weightUnit ?? "" },
    travelStatus: travel?.status ?? null,
  };
}

export const flightSummary = (flight, counts) => ({
  ...flight,
  kindLabel: FLIGHT_KIND_LABEL[flight.kind],
  statusLabel: FLIGHT_STATUS_LABEL[flight.status],
  daysToFlight: daysToFlight(flight.flightDate),
  cats: counts?.cats ?? 0,
  confirmed: counts?.confirmed ?? 0,
  ready: counts?.ready ?? 0,
});

// The whole flight: the flight, its cats and the cats waiting for a later flight.
export async function flightView(flight, now = Date.now()) {
  const flightCats = await store.flightCatsOf(flight.id);
  const details = await loadDetails(flight, flightCats);
  const cats = details.map((item) => cardOf(item, now));

  return {
    flight: flightSummary(flight, { cats: cats.length, confirmed: cats.filter((cat) => cat.proposal === "confirmed").length, ready: cats.filter((cat) => cat.ready).length }),
    cats,
  };
}

// The waiting list: cats that left a flight after a no (or a cancelled flight), for Mia to put on another flight.
export async function waitingView() {
  const rows = await store.waitingCats();
  const out = [];

  for (const row of rows) {
    const cat = await getCat(row.catId);
    const application = cat ? await getApplication(row.applicationId) : null;

    if (cat) out.push({ catId: row.catId, catName: cat.name, applicationId: row.applicationId, adopterName: application?.name ?? "", reason: row.waitingReason ?? "", since: row.waitingSince });
  }

  return out;
}

// The rows of the agent export for a flight, with the header.
export async function exportRows(flight) {
  const details = await loadDetails(flight, await store.flightCatsOf(flight.id));

  return details.map(exportRow);
}
