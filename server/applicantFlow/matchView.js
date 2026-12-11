import { getApplication } from "../applications.js";
import { getCat } from "../cats.js";
import { maskCat } from "../sensitiveFields.js";
import { liveVersion } from "../adverts/store.js";
import { travelStore } from "../travel/store.js";
import { getFormAnswers } from "../preAdoption/answersStore.js";
import { FORM2_FORM_ID } from "./form2.js";
import { applicationFlags } from "../applicationFlags/routes.js";

// The match view and the Call 2 pack of an application (client brief, 30 Nov 2026): the adopter, the matched cat and
// the call notes side by side, and the pack for whoever takes Call 2: the cat's profile, the fee, travel for their
// airport and the open points from Call 1. One read-only answer composed from what is already on the records; the
// screen shows it side by side and copies it as text. Never includes ID documents or contact details.
//
//   GET /api/applications/:id/match-view   (Admins and the Case Owner)

const CAT_LINES = [
  ["age", "Age (years)"],
  ["gender", "Sex"],
  ["breed", "Breed"],
  ["colour", "Colour"],
  ["energyLevel", "Energy"],
  ["lapCat", "Lap cat"],
  ["childFriendly", "Good with children"],
  ["catFriendly", "Good with other cats"],
  ["dogFriendly", "Good with dogs"],
  ["indoorOnly", "Indoor only"],
  ["personalitySummary", "Personality"],
  ["idealHome", "Ideal home"],
  ["honestNote", "Something an adopter should know"],
  ["fears", "Fears"],
  ["medicalSummary", "Medical"],
  ["vaccinated", "Vaccinated"],
  ["sterilized", "Neutered"],
  ["felvStatus", "FeLV"],
  ["fivStatus", "FIV"],
];
const ADOPTER_LINES = [
  ["whyAdopt", "Why they want to adopt"],
  ["adoptionMotivation", "What they hope a cat will bring"],
  ["previousCatExperience", "Cat experience"],
  ["householdInformation", "Household"],
  ["existingPets", "Existing pets"],
  ["workSchedule", "Work schedule and hours alone"],
];
const EMPTY = new Set(["", "n/a", "unknown", "-"]);

function lines(record, spec) {
  return spec
    .map(([key, label]) => ({ label, value: record[key] === null || record[key] === undefined ? "" : String(record[key]).trim() }))
    .filter((line) => !EMPTY.has(line.value.toLowerCase()));
}

async function catView(id, role) {
  const cat = maskCat(await getCat(id), role);

  if (!cat) return null;

  const live = await liveVersion(id).catch(() => null);

  return {
    id: String(cat.id),
    name: cat.name,
    status: cat.status,
    profile: lines(cat, CAT_LINES),
    advert: live ? { tagline: live.tagline, frontWindow: live.frontWindow, body: live.body } : null,
  };
}

export async function matchView(applicationId, role) {
  const application = await getApplication(applicationId);

  if (!application) return null;

  const [cats, travel, form2, flags] = await Promise.all([
    Promise.all((application.linkedCatIds ?? []).map((id) => catView(id, role))),
    travelStore().findByApplication(applicationId).catch(() => null),
    getFormAnswers(applicationId, FORM2_FORM_ID).catch(() => null),
    applicationFlags(applicationId).catch(() => []),
  ]);
  const airports = [...(form2?.answers?.nearestAirports ?? []).filter((item) => item !== "Other"), form2?.answers?.nearestAirportsOther].filter(Boolean).join(", ");

  return {
    adopter: {
      name: application.name,
      country: application.country,
      city: application.city,
      lines: lines(application, ADOPTER_LINES),
    },
    cats: cats.filter(Boolean),
    // The call summaries only. The AI concerns, recommendation, risk score and sentiment of older runs are not shown: no
    // AI output gives a verdict (client answers of 10 Dec 2026).
    notes: {
      call1: { completed: application.call1Completed, summary: application.call1Summary },
      call2: { required: application.call2Required, summary: application.call2Summary },
    },
    pack: {
      fee: application.adoptionFee || null,
      airports: airports || null,
      travel: travel
        ? {
            status: travel.status,
            travelDate: travel.travelDate,
            departureAirport: travel.departureAirport,
            arrivalAirport: travel.arrivalAirport,
            notes: travel.travelNotes,
          }
        : null,
      openPoints: {
        missingInformation: application.aiMissingInformation,
        suggestedQuestions: application.suggestedQuestions,
      },
      // The main things to ask on Call 2 (client test of 9 Dec 2026): what the references review found (the summary and
      // the mismatches with the application), the Reference Outcome a person set, and the flags for Mia from the forms.
      references: {
        notes: application.referenceNotes || null,
        outcome: application.referenceOutcome || null,
      },
      flags: flags.map(({ title, detail }) => ({ title, detail })),
    },
  };
}
