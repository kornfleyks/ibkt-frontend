import { FLIGHT_STATUS, PARTIES, PARTY_LABEL, COLLECTION_OPTIONS, collectionOption, BRINGER, COLLECTION_REGION } from "../../src/constants/flights.js";
import { ACTIVE_APPLICATIONS_STATUS_OPTIONS } from "../../src/constants/statuses/activeApplicationsStatuses.js";
import { StoreError } from "../database/boardStore.js";
import { getApplication } from "../applications.js";
import { getCat } from "../cats.js";
import { suggestedLaw } from "../contracts/build.js";
import { createLink, findLink, markUsed } from "../applicantLinks/store.js";
import { notifyApplication } from "../applicantFlow/common.js";
import { appLink } from "../mail/rescuerEmails.js";
import { sendFlightEmail } from "../mail/flightEmails.js";
import { travelStore } from "../travel/store.js";
import { cleanFlightInput, checkDates, canMoveTo, proposalState, ministryWindow, daysToFlight, travelValuesOf, isTooYoungToFly } from "./rules.js";
import { writeTravel, syncFlightToTravel, collectionValuesOf } from "./travelSync.js";
import { loadDetails, flightView, cardOf } from "./view.js";
import * as store from "./store.js";

// The operations of flights (docs/flights.md). The routes call these; every function throws a StoreError or an InputError
// with a message for the person, and does the work in an order that is safe to repeat: a claim in the database comes before
// an email, and is given back when the email fails.

const bad = (message, status = 400) => new StoreError(message, status);
const OPEN = [FLIGHT_STATUS.PLANNING, FLIGHT_STATUS.DATES_SENT, FLIGHT_STATUS.BOOKED];
const APPROVED = ACTIVE_APPLICATIONS_STATUS_OPTIONS.ADOPTION_STAGE.APPROVED_APPLICATION;
const ID_PATTERN = /^\d+$/;

export const actorOfUser = (user) => ({ id: user.sub, name: `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim(), firstName: user.firstName });

export async function needFlight(id) {
  if (!ID_PATTERN.test(String(id ?? ""))) throw bad("Flight not found.", 404);

  const flight = await store.getFlight(id);

  if (!flight) throw bad("Flight not found.", 404);

  return flight;
}

function needOpen(flight) {
  if (!OPEN.includes(flight.status)) throw bad(`This flight is ${flight.status === FLIGHT_STATUS.CANCELLED ? "cancelled" : "already on its way or over"}.`, 409);
}

// The cats of one application on a flight travel together, so work that concerns one of them concerns them all.
const groupByApplication = (details) => {
  const groups = new Map();

  for (const item of details) groups.set(item.flightCat.applicationId, [...(groups.get(item.flightCat.applicationId) ?? []), item]);

  return [...groups.values()];
};

// A cat record standing for a group of cats in an email: the names joined, and no "him" or "her".
function catOfGroup(group) {
  if (group.length === 1) return group[0].cat;

  const names = group.map((item) => item.cat.name);

  return { id: group[0].cat.id, name: `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`, gender: null };
}

// ---- flights

export async function createFlight(input, actor) {
  const clean = cleanFlightInput(input);

  checkDates(clean);

  return store.insertFlight(clean, actor);
}

async function applicationsOf(flight) {
  const cats = await store.flightCatsOf(flight.id);
  const ids = [...new Set(cats.map((row) => row.applicationId))];

  return Promise.all(ids.map((id) => getApplication(id)));
}

// Copies the flight onto the Travel record of every application on it.
async function syncAll(flight, actor) {
  const collections = await store.collectionsOf((await store.flightCatsOf(flight.id)).map((row) => row.applicationId));

  for (const application of await applicationsOf(flight)) {
    if (application) await syncFlightToTravel({ application, flight, collection: collections.find((row) => row.applicationId === String(application.id)), actor });
  }
}

export async function changeFlight(id, input, actor) {
  const flight = await needFlight(id);

  needOpen(flight);

  const clean = cleanFlightInput(input, { partial: true });

  if (Object.keys(clean).length === 0) throw bad("Nothing to change.");

  checkDates({ ...flight, ...clean });

  const updated = await store.updateFlight(flight.id, clean);
  const dateChanged = Object.hasOwn(clean, "flightDate") && clean.flightDate !== flight.flightDate;

  // The answers were about the old date. They are cleared, and the flight goes back to Planning until the new date is sent.
  if (dateChanged && [FLIGHT_STATUS.DATES_SENT, FLIGHT_STATUS.BOOKED].includes(flight.status)) {
    for (const row of await store.flightCatsOf(flight.id)) await store.clearConfirmations(row.catId);
    if (flight.status === FLIGHT_STATUS.DATES_SENT) await store.moveStatus(flight.id, FLIGHT_STATUS.DATES_SENT, FLIGHT_STATUS.PLANNING);
  }

  await syncAll(await store.getFlight(flight.id), actor);

  return { view: await flightView(await store.getFlight(flight.id)), dateChanged, asked: dateChanged && flight.status !== FLIGHT_STATUS.PLANNING };
}

// ---- the cats of a flight

// Puts the cats on the flight. A cat comes with the other cats of its application, because they travel together.
export async function addCats(id, catIds, actor) {
  const flight = await needFlight(id);

  needOpen(flight);

  if (!Array.isArray(catIds) || catIds.length === 0) throw bad("Choose at least one cat.");

  const toAdd = new Map();
  const applications = new Map();

  for (const catId of [...new Set(catIds.map(String))]) {
    if (!ID_PATTERN.test(catId)) throw bad("Invalid cat id.");

    const cat = await getCat(catId);

    if (!cat?.linkedAdopterId) throw bad(`${cat?.name ?? "That cat"} is not matched to an application.`);

    const application = applications.get(cat.linkedAdopterId) ?? (await getApplication(cat.linkedAdopterId));

    applications.set(cat.linkedAdopterId, application);

    if (application?.adoptionStage !== APPROVED) throw bad(`${cat.name}'s adoption is not approved yet.`);

    for (const linkedId of application.linkedCatIds ?? []) {
      const linked = String(linkedId) === catId ? cat : await getCat(String(linkedId));

      // Cats of one application travel together, so one young cat keeps the whole group off the flight.
      if (isTooYoungToFly(linked?.dateOfBirth)) throw bad(`${linked.name} is under six months old and cannot be put on a flight.`, 409);

      toAdd.set(String(linkedId), String(application.id));
    }
  }

  for (const catId of toAdd.keys()) {
    const existing = await store.getFlightCat(catId);

    if (existing?.state === "on_flight" && existing.flightId !== flight.id) throw bad(`${(await getCat(catId))?.name ?? "A cat"} is already on another flight.`, 409);
  }

  for (const [catId, applicationId] of toAdd) {
    const existing = await store.getFlightCat(catId);

    if (existing?.state === "on_flight" && existing.flightId === flight.id) continue;

    await store.putOnFlight({ catId, applicationId, flightId: flight.id });
    await store.ensurePrep(catId, applicationId);
    await store.resetPrepReminders(catId);
  }

  await syncAll(flight, actor);

  return flightView(flight);
}

// Takes a cat, and the other cats of its application, off the flight for good (not a "no": they do not wait).
export async function removeCat(id, catId, actor) {
  const flight = await needFlight(id);

  needOpen(flight);

  const row = await store.getFlightCat(catId);

  if (!row || row.flightId !== flight.id) throw bad("That cat is not on this flight.", 404);

  const application = await getApplication(row.applicationId);

  for (const other of await store.catsOfApplication(row.applicationId)) {
    if (other.flightId === flight.id) await store.takeOff(other.catId, { wait: false });
  }

  if (application) await writeTravel({ application, values: travelValuesOf({}), actor });

  return flightView(flight);
}

// ---- the proposed date

// The link and the email of one person for a group of cats. Resolves to "sent" or { failed } .
async function askOne({ flight, group, party, contact, actor }) {
  const primary = group[0];
  const link = await createLink({
    purpose: "flightdate",
    applicationId: primary.flightCat.applicationId,
    refereeSlot: PARTIES.indexOf(party) + 1,
    catId: primary.cat.id,
    email: contact.email,
    recipientName: contact.name,
    by: actor,
  });
  const result = await sendFlightEmail({
    kind: "proposal",
    to: contact.email,
    fields: { party, first: contact.first, cat: catOfGroup(group), flight, url: appLink(`/flight-date/${encodeURIComponent(link.code)}`) },
    actor: party === "adopter" ? actor : null,
    applicationId: party === "adopter" ? primary.flightCat.applicationId : null,
    catId: primary.cat.id,
  });

  if (result.status !== "sent") return { failed: result.status === "failed" ? result.error : "Email isn't set up on this server, so nothing was sent." };

  for (const item of group) await store.recordAsked({ catId: item.cat.id, party, flightId: flight.id, email: contact.email, name: contact.name });

  return "sent";
}

// Emails the proposed date to the adopter, the Rescue Partner and the foster of every cat that has not been asked (or of all,
// with `again`, when the date changed). Resolves to { sent, failed, noEmail, view }.
export async function sendProposal(id, { again = false } = {}, actor) {
  const flight = await needFlight(id);

  needOpen(flight);

  if (!flight.flightDate) throw bad("Set the flight date first.");

  const details = await loadDetails(flight, await store.flightCatsOf(flight.id));

  if (details.length === 0) throw bad("Add the cats to the flight first.");

  const result = { sent: 0, failed: [], noEmail: [] };

  for (const group of groupByApplication(details)) {
    const asked = (item, party) => item.confirmations.some((row) => row.party === party && row.sentAt);

    for (const party of PARTIES) {
      // The adopter is asked once for the whole application. The Rescue Partner and the foster are asked for each cat.
      const units = party === "adopter" ? [group] : group.map((item) => [item]);

      for (const unit of units) {
        if (!again && unit.every((item) => asked(item, party))) continue;

        const contact = unit[0].contacts[party];

        if (!contact) {
          result.noEmail.push({ catName: unit.map((item) => item.cat.name).join(" and "), party: PARTY_LABEL[party] });
          continue;
        }

        const outcome = await askOne({ flight, group: unit, party, contact, actor }).catch((err) => ({ failed: err.message }));

        if (outcome === "sent") result.sent += 1;
        else result.failed.push({ catName: unit.map((item) => item.cat.name).join(" and "), party: PARTY_LABEL[party], error: outcome.failed });
      }
    }
  }

  if (result.sent > 0 && flight.status === FLIGHT_STATUS.PLANNING) await store.moveStatus(flight.id, FLIGHT_STATUS.PLANNING, FLIGHT_STATUS.DATES_SENT);

  return { ...result, view: await flightView(await store.getFlight(flight.id)) };
}

// What a link of the proposed date shows. null when the link works for nothing (use the same 404 for every case).
// { state: "open" | "answered" | "stale", catNames, date, answer? }
export async function openDateLink(code) {
  const link = await findLink(code, "flightdate");

  if (!link?.catId) return null;

  const party = PARTIES[(link.refereeSlot ?? 0) - 1];
  const row = await store.getFlightCat(link.catId);

  if (!party) return null;

  const stale = { link, party, state: "stale", catNames: [], date: null };

  if (row?.state !== "on_flight") return stale;

  const flight = await store.getFlight(row.flightId);
  const group = party === "adopter" ? (await store.flightCatsOf(flight.id)).filter((item) => item.applicationId === row.applicationId) : [row];
  const rows = await store.confirmationsOf(group.map((item) => item.catId));
  const mine = rows.filter((item) => item.party === party && item.flightId === flight.id);
  const names = (await Promise.all(group.map((item) => getCat(item.catId)))).filter(Boolean).map((cat) => cat.name);

  if (!OPEN.includes(flight.status) || mine.length === 0) return { ...stale, catNames: names };

  const answered = mine.find((item) => item.answer);

  return { link, party, group, flight, state: answered ? "answered" : "open", answer: answered?.answer ?? null, catNames: names, date: flight.flightDate };
}

// The answer of a person. "yes" records it. "no" takes the cat (and the cats of its application) off the flight and tells the
// Case Owner and Mia. Resolves to { state, answer }.
export async function answerDate(code, answer) {
  if (answer !== "yes" && answer !== "no") throw bad("Choose yes or no.");

  const open = await openDateLink(code);

  if (!open) return null;
  if (open.state === "stale") return { state: "stale" };
  if (open.state === "answered") return { state: "answered", answer: open.answer };

  const { link, party, group, flight } = open;
  let claimed = false;

  for (const item of group) claimed = (await store.recordAnswer({ catId: item.catId, party, flightId: flight.id, answer })) || claimed;

  if (!claimed) return { state: "answered", answer: (await openDateLink(code))?.answer ?? answer };

  await markUsed(link.id);

  const first = await getCat(group[0].catId);
  const application = await getApplication(group[0].applicationId);

  if (answer === "no") {
    const reason = `${PARTY_LABEL[party]} said ${flight.flightDate} does not work`;

    for (const other of await store.catsOfApplication(group[0].applicationId)) {
      if (other.flightId === flight.id) await store.takeOff(other.catId, { wait: true, reason });
    }

    await writeTravel({ application, values: travelValuesOf({}), actor: { id: "", name: "Flight date link" } }).catch((err) => console.error("Flights: the Travel record could not be cleared.", err.message));
    notifyApplication({ application, message: `${PARTY_LABEL[party]} said the flight date ${flight.flightDate} does not work for ${open.catNames.join(" and ")}. They are waiting for a later flight.`.slice(0, 255) });
  } else if (first) {
    const rows = await store.confirmationsOf(group.map((item) => item.catId));

    if (proposalState(rows.filter((row) => row.catId === group[0].catId)) === "confirmed") {
      notifyApplication({ application, message: `Everyone has confirmed ${flight.flightDate} for ${open.catNames.join(" and ")}.`.slice(0, 255) });
    }
  }

  return { state: "answered", answer };
}

// ---- status and the flight day emails

const STAMP = { guide: "guide_sent_at", details: "details_sent_at", departed: "departed_sent_at", landed: "landed_sent_at", briefing: "briefing_sent_at" };
const SENT_FIELD = { guide: "guideSentAt", details: "detailsSentAt", departed: "departedSentAt", landed: "landedSentAt", briefing: "briefingSentAt" };

// The email of a flight day step to every cat that has not had it. A step is claimed for each application before the email, so
// two clicks send it once, and given back when the email fails (a second press sends only to those). Resolves to
// { sent, failed, noEmail }.
export async function sendDayEmails(id, kind, actor) {
  const flight = await needFlight(id);
  const column = STAMP[kind];

  if (!column) throw bad("Unknown email.");
  if (flight.status === FLIGHT_STATUS.CANCELLED) throw bad("This flight is cancelled.", 409);
  if (kind === "guide" && ![FLIGHT_STATUS.BOOKED, FLIGHT_STATUS.DEPARTED, FLIGHT_STATUS.LANDED].includes(flight.status)) throw bad("The guide goes out when the flight is booked.", 409);
  if (kind === "departed" && ![FLIGHT_STATUS.DEPARTED, FLIGHT_STATUS.LANDED].includes(flight.status)) throw bad("The flight has not left yet.", 409);
  if (kind === "landed" && flight.status !== FLIGHT_STATUS.LANDED) throw bad("The flight has not landed yet.", 409);
  if (kind === "details" && !flight.flightNumber) throw bad("Add the flight number first.");
  if (kind === "briefing" && !flight.flightDate) throw bad("Set the flight date first.");

  const details = await loadDetails(flight, await store.flightCatsOf(flight.id));
  const result = { sent: 0, failed: [], noEmail: [] };
  // The briefing is for each cat's foster. The others go to the adopter, once for each application.
  const units = kind === "briefing" ? details.map((item) => [item]) : groupByApplication(details);

  for (const unit of units) {
    const primary = unit[0];
    const names = unit.map((item) => item.cat.name).join(" and ");
    const contact = kind === "briefing" ? primary.contacts.foster : primary.contacts.adopter;

    if (primary.flightCat[SENT_FIELD[kind]]) continue;

    if (!contact) {
      result.noEmail.push({ catName: names, party: kind === "briefing" ? "Foster" : "Adopter" });
      continue;
    }

    if (!(await store.claimStamp(primary.cat.id, column))) continue;

    for (const other of unit.slice(1)) await store.claimStamp(other.cat.id, column);

    try {
      let url = null;

      if (kind === "briefing") {
        const link = await createLink({ purpose: "dropoff", applicationId: primary.flightCat.applicationId, catId: primary.cat.id, email: contact.email, recipientName: contact.name, by: actor });

        url = appLink(`/drop-off/${encodeURIComponent(link.code)}`);
      }

      const outcome = await sendFlightEmail({
        kind,
        to: contact.email,
        fields: { first: contact.first, cat: catOfGroup(unit), flight, collection: primary.collection, bringer: primary.prep?.bringer ?? null, url },
        actor: kind === "briefing" ? null : actor,
        applicationId: kind === "briefing" ? null : primary.flightCat.applicationId,
        catId: primary.cat.id,
      });

      if (outcome.status !== "sent") throw new Error(outcome.status === "failed" ? outcome.error : "Email isn't set up on this server, so nothing was sent.");

      result.sent += 1;
    } catch (err) {
      for (const item of unit) await store.releaseStamp(item.cat.id, column);
      result.failed.push({ catName: names, party: kind === "briefing" ? "Foster" : "Adopter", error: err.message });
    }
  }

  return result;
}

const AUTO_EMAIL = { booked: "guide", departed: "departed", landed: "landed" };

// Moves a flight to booked, departed, landed or cancelled. The Travel status of each application follows. Booked sends the
// settling-in guide, departed and landed send their update to the adopters (an unsent one can be sent again with sendDayEmails).
export async function setStatus(id, to, actor) {
  const flight = await needFlight(id);

  if (![FLIGHT_STATUS.BOOKED, FLIGHT_STATUS.DEPARTED, FLIGHT_STATUS.LANDED, FLIGHT_STATUS.CANCELLED].includes(to)) throw bad("Choose booked, on their way, landed or cancelled.");
  if (!canMoveTo(flight.status, to)) throw bad(`A flight that is ${flight.status} cannot be set to ${to}.`, 409);
  if (to === FLIGHT_STATUS.BOOKED && !flight.flightDate) throw bad("Set the flight date first.");
  if (to === FLIGHT_STATUS.BOOKED && (await store.flightCatsOf(flight.id)).length === 0) throw bad("Add the cats to the flight first.");

  if (!(await store.moveStatus(flight.id, flight.status, to))) throw bad("The flight status just changed. Reload and try again.", 409);

  // Landing today is the arrival date unless one was set.
  if (to === FLIGHT_STATUS.LANDED && !flight.arrivalDate) await store.updateFlight(flight.id, { arrivalDate: new Date().toISOString().slice(0, 10) });

  const updated = await store.getFlight(flight.id);
  let emails = null;

  if (to === FLIGHT_STATUS.CANCELLED) {
    const reason = "The flight was cancelled";

    for (const application of await applicationsOf(flight)) {
      if (!application) continue;

      for (const other of await store.catsOfApplication(application.id)) {
        if (other.flightId === flight.id) await store.takeOff(other.catId, { wait: true, reason });
      }

      await writeTravel({ application, values: travelValuesOf({}), actor });
      notifyApplication({ application, message: `The flight "${flight.name}" was cancelled. ${application.name}'s cats are waiting for a later flight.`.slice(0, 255) });
    }
  } else {
    await syncAll(updated, actor);
    emails = await sendDayEmails(flight.id, AUTO_EMAIL[to], actor);
  }

  return { view: await flightView(updated), emails };
}

// ---- the collection choice

// The region whose options apply to an application (England or Scotland), from its address, or null when it is not clear.
export function regionOfApplication(application) {
  const law = suggestedLaw(application);

  if (law === "scotland") return COLLECTION_REGION.SCOTLAND;
  if (law === "england_wales") return COLLECTION_REGION.ENGLAND;

  return null;
}

// Emails the collection form to one application. `region` is needed when the address does not say. Resolves to { sent }.
export async function sendCollection(applicationId, { region = null } = {}, actor) {
  const application = await getApplication(applicationId);

  if (!application) throw bad("Application not found.", 404);
  if (application.adoptionStage !== APPROVED) throw bad("The adoption is not approved yet.", 409);
  if (!application.email) throw bad("This application has no email address.");

  const existing = await store.getCollection(applicationId);
  const chosen = region ?? existing?.region ?? regionOfApplication(application);

  if (!COLLECTION_OPTIONS[chosen]) throw bad("Choose England or Scotland: the address does not say which applies.");

  const cats = (await Promise.all((application.linkedCatIds ?? []).map((catId) => getCat(catId)))).filter(Boolean);
  const link = await createLink({ purpose: "collection", applicationId, email: application.email, recipientName: application.name, by: actor });
  const names = cats.map((cat) => cat.name);
  const catLike = { id: cats[0]?.id ?? applicationId, name: names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "your cat"), gender: names.length === 1 ? cats[0].gender : null };
  const result = await sendFlightEmail({
    kind: "collection",
    to: application.email,
    fields: { first: String(application.name ?? "").trim().split(/\s+/)[0] || "there", cat: catLike, region: chosen, url: appLink(`/collection/${encodeURIComponent(link.code)}`) },
    actor,
    applicationId,
  });

  if (result.status !== "sent") throw bad(result.status === "failed" ? `The email could not be sent: ${result.error}` : "Email isn't set up on this server, so nothing was sent.");

  await store.recordCollectionSent(applicationId, chosen);

  return { sent: true };
}

// Emails the form to every application on the flight that has not chosen and was not asked. Applications whose region is
// not clear are listed in `needRegion`.
export async function sendCollections(id, actor) {
  const flight = await needFlight(id);
  const details = await loadDetails(flight, await store.flightCatsOf(flight.id));
  const result = { sent: 0, failed: [], needRegion: [] };

  for (const group of groupByApplication(details)) {
    const { application, collection } = group[0];

    if (collection?.choice || collection?.sentAt) continue;

    if (!collection?.region && !regionOfApplication(application)) {
      result.needRegion.push({ applicationId: String(application.id), adopterName: application.name });
      continue;
    }

    try {
      await sendCollection(application.id, {}, actor);
      result.sent += 1;
    } catch (err) {
      result.failed.push({ adopterName: application.name, error: err.message });
    }
  }

  return { ...result, view: await flightView(flight) };
}

const NOTE_MAX = 500;
const cleanNote = (value) => (typeof value === "string" ? value.trim().slice(0, NOTE_MAX) : "");

// Writes the choice on the Travel record when there is one (a flight sets it when it makes the record).
async function copyCollectionToTravel(applicationId, collection, actor) {
  const application = await getApplication(applicationId);

  if (application && (await travelStore().findByApplication(applicationId))) await writeTravel({ application, values: collectionValuesOf(collection), actor });
}

// What the collection link shows: { catNames, region, options, choice, note } or null.
export async function openCollectionLink(code) {
  const link = await findLink(code, "collection");

  if (!link) return null;

  const collection = await store.getCollection(link.applicationId);
  const application = await getApplication(link.applicationId);

  if (!collection || !application) return null;

  const cats = (await Promise.all((application.linkedCatIds ?? []).map((catId) => getCat(catId)))).filter(Boolean);

  return { link, application, collection, catNames: cats.map((cat) => cat.name), options: COLLECTION_OPTIONS[collection.region] ?? [] };
}

export async function answerCollection(code, { choice, note }) {
  const open = await openCollectionLink(code);

  if (!open) return null;

  if (!collectionOption(open.collection.region, choice)) throw bad("Choose one of the options.");

  await store.saveCollectionChoice(open.application.id, { choice, note: cleanNote(note) });

  const saved = await store.getCollection(open.application.id);

  await copyCollectionToTravel(open.application.id, saved, { id: "", name: "Collection link" }).catch((err) => console.error("Flights: the collection choice could not be copied to the Travel record.", err.message));
  notifyApplication({ application: open.application, message: `${open.application.name} chose how to collect ${open.catNames.join(" and ")}: ${collectionOption(saved.region, choice).label}.`.slice(0, 255) });

  return { ok: true };
}

// Staff type the choice for an adopter (a phone call, a message).
export async function setCollectionByStaff(applicationId, { region, choice, note }, actor) {
  const application = await getApplication(applicationId);

  if (!application) throw bad("Application not found.", 404);
  if (!COLLECTION_OPTIONS[region]) throw bad("Choose England or Scotland.");
  if (!collectionOption(region, choice)) throw bad("Choose one of the options.");

  await store.setCollection(applicationId, { region, choice, note: cleanNote(note) });
  await copyCollectionToTravel(applicationId, await store.getCollection(applicationId), actor);

  return { ok: true };
}

// ---- the rescuer's countdown and the hand-over

const PREP_STEPS = ["vet", "crate", "ministry", "notSedated", "bringer"];

// One step of a cat's countdown, from the Rescue Partner or from staff. `value`: the vet check ("done" or "skipped") or the
// bringer; `undo` takes a step back. The ministry check can be ticked only inside its window by the Rescue Partner.
export async function setPrepStep({ catId, step, value = null, undo = false, source }) {
  const row = await store.getFlightCat(catId);

  if (row?.state !== "on_flight") throw bad("This cat is not on a flight yet.", 409);

  const flight = await store.getFlight(row.flightId);

  if (!OPEN.includes(flight.status)) throw bad("The flight is already on its way or over.", 409);

  await store.ensurePrep(catId, row.applicationId);

  if (step === "dropoff") {
    if (undo) throw bad("A hand-over cannot be undone here.");
    if (await store.claimDropoff(catId, source)) {
      const application = await getApplication(row.applicationId);
      const cat = await getCat(catId);

      notifyApplication({ application, message: `${cat?.name ?? "A cat"} was handed over for the flight (${source}).`.slice(0, 255) });
    }

    return { ok: true };
  }

  if (!PREP_STEPS.includes(step)) throw bad("Unknown step.");

  if (undo) {
    await store.clearPrepStep(catId, step);

    return { ok: true };
  }

  if (step === "vet" && !["done", "skipped"].includes(value)) throw bad("Choose done or skipped.");
  if (step === "bringer" && !Object.values(BRINGER).includes(value)) throw bad("Choose the Rescue Partner, the foster or the agent.");

  if (step === "ministry" && source === "rescuer") {
    const window = ministryWindow(flight.flightDate, null);

    if (window.state === "unknown") throw bad("The flight date is not set yet.", 409);
    if (window.state === "not_open") throw bad(`The ministry check opens on ${window.opensOn}, a week before the flight.`, 409);
  }

  await store.setPrepStep(catId, step, step === "vet" || step === "bringer" ? value : null);

  return { ok: true };
}

// The Rescue Partner's countdown for a cat: { onFlight, flight?, items?, waiting? }.
export async function countdownView(cat, now = Date.now()) {
  const row = await store.getFlightCat(cat.id);

  if (!row) return { onFlight: false };
  if (row.state === "waiting") return { onFlight: false, waiting: row.waitingReason ?? "A later flight is being planned." };

  const flight = await store.getFlight(row.flightId);
  const [detail] = await loadDetails(flight, [row]);
  const card = cardOf(detail, now);

  return {
    onFlight: true,
    flight: { name: flight.name, date: flight.flightDate, status: flight.status, daysToFlight: daysToFlight(flight.flightDate, now) },
    items: card.countdown,
    ministry: ministryWindow(flight.flightDate, detail.prep?.ministryCheckedAt, now),
    bringer: card.bringer,
    dropoffAt: row.dropoffAt,
    ready: card.ready,
    proposal: card.proposal,
    collection: card.collection ? { label: card.collection.label, answered: Boolean(card.collection.choice) } : null,
  };
}

// ---- the foster's hand-over link

export async function openDropoffLink(code) {
  const link = await findLink(code, "dropoff");

  if (!link?.catId) return null;

  const row = await store.getFlightCat(link.catId);
  const cat = await getCat(link.catId);

  if (!cat || row?.state !== "on_flight") return null;

  const flight = await store.getFlight(row.flightId);

  return { link, cat, row, flight, done: Boolean(row.dropoffAt) };
}

export async function confirmDropoff(code) {
  const open = await openDropoffLink(code);

  if (!open) return null;

  await setPrepStep({ catId: open.cat.id, step: "dropoff", source: "foster" });
  await markUsed(open.link.id);

  return { ok: true };
}
