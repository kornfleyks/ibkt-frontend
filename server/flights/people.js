import { FOSTERS } from "../../src/constants/boards/fosters.js";
import { readRecord } from "../database/boardRecords.js";
import { isDatabaseBoard } from "../database/switches.js";
import { partnerOf } from "../catForm/partner.js";
import { getRow } from "../goingHome/store.js";
import { FIRST_NAME } from "../applicantFlow/common.js";

// The people of a cat who are written to about its flight (docs/flights.md): the adopter (from the application), the Rescue
// Partner (their login) and the foster (the foster record, else the foster the Rescue Partner named on the going-home list).

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const validEmail = (value) => (EMAIL_PATTERN.test(String(value ?? "").trim()) ? String(value).trim() : null);

// { name, first, email } of the foster looking after the cat, or null. Never throws.
export async function fosterOf(cat) {
  try {
    if (cat.linkedFosterId && isDatabaseBoard("fosters")) {
      const foster = await readRecord("fosters", { email: { column: FOSTERS.COLUMNS.EMAIL } }, cat.linkedFosterId);
      const email = validEmail(foster?.email);

      if (email) return { name: foster.name, first: FIRST_NAME(foster.name), email };
    }

    const row = await getRow(cat.id);
    const email = validEmail(row?.fosterEmail);

    return email ? { name: row.fosterName || "the foster", first: FIRST_NAME(row.fosterName), email } : null;
  } catch (err) {
    console.error(`Flights: the foster of cat ${cat.id} could not be read.`, err.message);

    return null;
  }
}

// { adopter, rescuer, foster }, each { name, first, email } or null when there is no email to write to.
export async function contactsOf(cat, application) {
  const adopterEmail = validEmail(application?.email);
  const partner = cat.rescuerId ? await partnerOf(cat.rescuerId).catch(() => null) : null;

  return {
    adopter: adopterEmail ? { name: application.name, first: FIRST_NAME(application.name), email: adopterEmail } : null,
    rescuer: partner ? { name: partner.firstName, first: partner.firstName || "there", email: partner.email } : null,
    foster: await fosterOf(cat),
  };
}
