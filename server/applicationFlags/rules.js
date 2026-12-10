import { OUTDOOR_ACCESS } from "../../src/constants/forms/preAdoptionForm.js";

// Flags for Mia (client answers of 10 Dec 2026): an answer on Form 1 or Form 2 that departs from a documented IBKT
// requirement. The rules read the applicant's own answers and judge nothing else. Kept free of the database so they are
// easy to test.
//
//   outdoor_access      IBKT cats live indoors only, and a catio counts as indoors. Garden access or supervised outdoor
//                       time is flagged.
//   insurance_refused   Pet insurance is required. An applicant who will not have it is flagged.
//
// Food is guidance only and is never flagged.

export const FLAG = { OUTDOOR_ACCESS: "outdoor_access", INSURANCE_REFUSED: "insurance_refused" };

const clean = (value) => (typeof value === "string" ? value.trim() : "");

// Records made before 10 Dec 2026 hold the earlier wording ("...with a catio so the can still experience...") and
// "Indoor-outdoor", so a catio is recognised by its word and anything else except "Indoors only" is outdoor access.
const isIndoorsOnly = (answer) => answer === OUTDOOR_ACCESS.INDOORS_ONLY || /catio/i.test(answer);

// [{ key, title, detail, source }] for the answers given. `form1` and `form2` are the saved answers of each form, or null.
export function flagsFrom({ form1 = null, form2 = null } = {}) {
  const flags = [];
  const outdoor = clean(form1?.outdoorAccess);
  const insurance = clean(form2?.insurance);

  if (outdoor && !isIndoorsOnly(outdoor)) {
    flags.push({
      key: FLAG.OUTDOOR_ACCESS,
      title: "Outdoor access",
      detail: `On Form 1 the applicant chose "${outdoor}". IBKT cats live indoors only, and a catio counts as indoors.`,
      source: "Form 1",
    });
  }

  if (insurance && insurance !== "Yes") {
    flags.push({
      key: FLAG.INSURANCE_REFUSED,
      title: "Pet insurance not accepted",
      detail: `On Form 2 the applicant answered "${insurance}" to pet insurance. IBKT requires pet insurance.`,
      source: "Form 2",
    });
  }

  return flags;
}
