import { ACTIVE_APPLICATIONS_STATUS_OPTIONS } from "../../src/constants/statuses/activeApplicationsStatuses.js";
import { InputError } from "../database/boardRecords.js";
import { getCat } from "../cats.js";
import { LAWS, LAW_KEYS, MAX_CATS, contractDocument } from "./terms.js";
import { renderPdf } from "./pdf.js";
import { contractSettings } from "./settings.js";

// Builds the contract of an application from its record (docs/contracts.md): who may have one, what is typed (the law and
// the fee), the text of the agreement and the PDF of each step (draft, final, signed).

const STAGES = ACTIVE_APPLICATIONS_STATUS_OPTIONS.ADOPTION_STAGE;
const has = (value) => Boolean(String(value ?? "").trim()) && !["n/a", "hidden"].includes(String(value).trim().toLowerCase());
const clean = (value, max = 300) => (has(value) ? String(value).replace(/\s+/g, " ").trim().slice(0, max) : "");

const dateText = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ""));

  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
};

// The adoption fee as typed: a plain number of pounds, "250" or "250.50". Answers it without a pound sign or a trailing ".00".
export function cleanFee(value) {
  const text = String(value ?? "").replace(/[\s,£]/g, "");

  if (!/^\d{1,5}(\.\d{1,2})?$/.test(text) || Number(text) <= 0) throw new InputError("Enter the adoption fee as a number of pounds, for example 250.");

  return text.replace(/\.00$/, "").replace(/(\.\d)0$/, "$1");
}

export function cleanLaw(value) {
  if (!LAW_KEYS.includes(value)) throw new InputError("Choose England and Wales or Scotland.");

  return value;
}

// The law to suggest for the adopter's address, or null when it is not clear (the volunteer chooses).
export function suggestedLaw(application) {
  const where = `${application.address ?? ""} ${application.city ?? ""} ${application.country ?? ""}`.toLowerCase();

  if (/\bscotland\b|\b(edinburgh|glasgow|aberdeen|dundee|inverness|stirling|perth)\b/.test(where)) return "scotland";
  if (/\b(england|wales|united kingdom|uk|great britain)\b/.test(where)) return "england_wales";

  return null;
}

// The cats of the contract from the application's linked cats: [{ id, record }]. Throws plain messages for what the
// contract cannot cover.
export async function contractCats(application) {
  const ids = (application.linkedCatIds ?? []).map(String);

  if (ids.length === 0) throw new InputError("Match a cat to this application first.");
  if (ids.length > MAX_CATS) throw new InputError(`The contract covers one or two cats. This application has ${ids.length}.`);

  const cats = await Promise.all(ids.map((id) => getCat(id)));

  if (cats.some((cat) => !cat)) throw new InputError("A matched cat could not be found.");

  return cats;
}

const yesNo = (value) => (value === "Yes" ? "Yes" : value === "Planned" ? "Planned" : "To be confirmed");

// The cat as the contract shows it, from its record only.
function contractCat(cat) {
  const date = dateText(cat.dateOfBirth);

  return {
    species: "Cat",
    name: clean(cat.name, 80),
    catCode: clean(cat.catCode, 20),
    breed: clean(cat.breed, 80),
    microchip: clean(cat.microchipNumber, 40),
    dateOfBirth: date,
    sex: clean(cat.gender, 20),
    description: clean(cat.colour, 80),
    tests: [
      ["FIV", clean(cat.fivStatus, 40) || "To be confirmed"],
      ["FeLV", clean(cat.felvStatus, 40) || "To be confirmed"],
      ["Anti-Rabies", dateText(cat.rabiesVaccination) || "To be confirmed"],
      ["PCH/Tricat", [dateText(cat.firstTricat) && `first ${dateText(cat.firstTricat)}`, dateText(cat.boosterTricat) && `booster ${dateText(cat.boosterTricat)}`].filter(Boolean).join(", ") || "To be confirmed"],
      ["Neutered or spayed", yesNo(cat.sterilized)],
      ["Microchipped", has(cat.microchipNumber) ? "Yes" : "To be confirmed"],
    ],
    other: clean(cat.medicalSummary, 700),
  };
}

// Why this application cannot have a contract yet: a list of plain sentences, empty when it can.
export function contractProblems(application, { cats = null } = {}) {
  const problems = [];

  if (![STAGES.APPROVED_APPLICATION, STAGES.COMPLETED_APPLICATION].includes(application.adoptionStage)) problems.push("The application must be approved before a contract is made.");
  if (!String(application.email ?? "").trim()) problems.push("The application has no email address.");
  if (cats && cats.length === 0) problems.push("Match a cat to this application first.");

  const { missing } = contractSettings();

  if (missing.length > 0) problems.push(`The bank details are not set on the server (${missing.join(", ")}).`);

  return problems;
}

// The text of the agreement as blocks, from the record and the typed law and fee. { title, blocks }. `draft` leaves the
// microchip number out (terms.js).
export function contractContent({ application, cats, law, fee, draft = false }) {
  const { bank, agency } = contractSettings();

  return contractDocument({
    law,
    fee,
    draft,
    adopter: { name: clean(application.name, 120), email: clean(application.email, 160), phone: clean(application.phone, 40), address: clean(String(application.address ?? "").trim().replace(/\s*[\r\n]+\s*/g, ", "), 300) },
    agency,
    cats: cats.map(contractCat),
    bank,
  });
}

const longDate = (value) => new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

// The PDF of a step. `content` is the saved { title, blocks }.
//   draft   no signatures, marked DRAFT
//   final   IBKT has signed (typed name and date), the adopter's place is empty
//   signed  both have signed
export function contractPdf({ kind, content, law, adopterName, ibktSignedBy = null, ibktSignedAt = null, adopterSignedAt = null, adopterSignature = null }) {
  const blocks = [...content.blocks];

  if (kind !== "draft") {
    blocks.push({
      type: "sig",
      title: "Signatures",
      parties: [
        { label: "Itty Bitty Kitty Tails Ltd.", signature: ibktSignedBy, detail: ibktSignedBy ? `Signed for Itty Bitty Kitty Tails Ltd. by ${ibktSignedBy} on ${longDate(ibktSignedAt)}` : "" },
        {
          label: "Adopter's Signature",
          signature: kind === "signed" ? adopterSignature : null,
          detail: kind === "signed" ? `Signed online by ${adopterName} on ${longDate(adopterSignedAt)}` : "Not signed yet. The adopter signs online from the link in the email.",
        },
      ],
    });
  }

  return renderPdf({
    title: content.title,
    subtitle: kind === "draft" ? `Draft for ${adopterName} (${LAWS[law].label})` : `Between Itty Bitty Kitty Tails Ltd. and ${adopterName} (${LAWS[law].label})`,
    blocks,
    draft: kind === "draft",
    footer: `Pet Adoption Agreement: ${adopterName}`,
  });
}
