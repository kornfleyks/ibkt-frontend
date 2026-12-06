// Flights and flight day (client brief, 30 Nov 2026, section 5; docs/flights.md). Shared by the server and the screens.

export const FLIGHT_KIND = { CONSOLIDATED: "consolidated", AD_HOC: "ad_hoc" };

export const FLIGHT_KIND_LABEL = {
  consolidated: "Consolidated cargo",
  ad_hoc: "Ad hoc (set by the agent)",
};

// planning: cats are being added. dates_sent: the proposed date was emailed. booked: the agent has the flight (the
// settling-in guide goes to the adopters). departed and landed: the flight day updates go to the adopters.
export const FLIGHT_STATUS = { PLANNING: "planning", DATES_SENT: "dates_sent", BOOKED: "booked", DEPARTED: "departed", LANDED: "landed", CANCELLED: "cancelled" };

export const FLIGHT_STATUS_LABEL = {
  planning: "Planning",
  dates_sent: "Date sent",
  booked: "Booked",
  departed: "On their way",
  landed: "Landed",
  cancelled: "Cancelled",
};

// The people asked to confirm the proposed date, in the order they are emailed.
export const PARTY = { ADOPTER: "adopter", RESCUER: "rescuer", FOSTER: "foster" };
export const PARTY_LABEL = { adopter: "Adopter", rescuer: "Rescue Partner", foster: "Foster" };
export const PARTIES = [PARTY.ADOPTER, PARTY.RESCUER, PARTY.FOSTER];

// A cat is on a flight, or waits for a later one after somebody answered no.
export const CAT_STATE = { ON_FLIGHT: "on_flight", WAITING: "waiting" };

// The collection choice of the adopter (Form E of the forms document). Only the options of the adopter's country apply.
export const COLLECTION_REGION = { ENGLAND: "england", SCOTLAND: "scotland" };

export const COLLECTION_REGION_LABEL = { england: "England", scotland: "Scotland" };

export const COLLECTION_OPTIONS = {
  england: [
    { key: "airport_same_day", label: "I will collect my cat from the airport on the day of arrival", detail: "Same-day collection at the airport." },
    { key: "pet_taxi", label: "I would like a pet taxi to bring my cat to me", detail: "You arrange and pay for the pet taxi." },
  ],
  scotland: [
    { key: "quarantine_2_days", label: "I will collect my cat after the 2 days of quarantine", detail: "Your cat stays 2 days in quarantine first." },
    { key: "pets_on_the_move", label: "I would like Pets on the Move to deliver my cat on the day of arrival", detail: "Same-day delivery. You arrange and pay for it." },
  ],
};

export const collectionOption = (region, key) => (COLLECTION_OPTIONS[region] ?? []).find((option) => option.key === key) ?? null;

// Who brings the cat to the agent or the airport.
export const BRINGER = { RESCUER: "rescuer", FOSTER: "foster", AGENT: "agent" };
export const BRINGER_LABEL = { rescuer: "The Rescue Partner", foster: "The foster", agent: "The agent collects" };

// The ministry check is done between 1 week and 48 hours before the flight.
export const MINISTRY_WINDOW_DAYS = 7;
export const MINISTRY_DEADLINE_HOURS = 48;

// Chasing, not in the brief, so it follows the other chasers: an unanswered date is chased every 2 days, at most 3 times,
// and then the Case Owner and Mia are told once.
export const DATE_CHASE_EVERY_DAYS = 2;
export const DATE_CHASE_MAX = 3;

export const FLIGHT_FIELDS_MAX = { name: 120, agent: 120, flightNumber: 30, airport: 120, notes: 2000, url: 300 };
