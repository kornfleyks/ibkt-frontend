import crypto from "node:crypto";
import fs from "node:fs";

// The Rescuer Agreement that an approved rescuer signs before signing up to
// Oriel (docs/rescuer-agreement.md).

// The agreement as it is shown and signed. When the wording changes, raise
// the version, replace the PDF, and keep the ids of the points that mean the
// same thing. The text of each point is stored with the signature, so an old
// signature always shows what was agreed.
//
// Version 3.0-draft (11 Dec 2026): the summary page and the 8 acknowledgements
// are the text of "Rescue Partner Onboarding and Collaboration Agreement
// Summary v2". The PDF is the full agreement v3 with every tracked change
// accepted. Mia's comments on v3 are not settled and the blanks in it (date,
// the rescuer's details, Schedule 3) are not filled in, so the version stays a
// draft until she sends the final text.
export const AGREEMENT = {
  version: "3.0-draft",
  // Shown next to the version.
  date: "11 December 2026",
  // Relative to the app's base address (the files are in public/).
  file: "agreements/rescuer-agreement.pdf",
  goldStandardFile: "agreements/ibkt-gold-standard.pdf",
  // The page above the acknowledgements.
  summary: {
    intro: [
      "This agreement puts our partnership in writing, setting out how we work together, what you can expect from us and what we ask of you.",
      "We've summarised the key points below to help you understand the agreement before signing.",
    ],
    sections: [
      {
        title: "How the partnership works",
        paragraphs: [
          "You can submit individual cats for consideration. IBKT reviews the information provided and decides whether each cat can be accepted into its rehoming programme.",
          "For enrolled cats, IBKT exclusively coordinates adoption enquiries, screening and rehoming arrangements. You remain free to rehome cats not enrolled with IBKT independently.",
          "Both IBKT and the rescuer must approve the initial adopter before the adoption proceeds.",
          "Where an initial placement does not proceed following arrival in the UK, or an adopted cat subsequently returns to IBKT's care, IBKT manages future placement decisions in accordance with the agreement.",
          "Where relocation is required, IBKT can liaise with its designated relocation agent to arrange transport. Any onward transport can be discussed separately.",
          "Both parties commit to honest, respectful communication and to providing accurate, up-to-date information about each cat.",
        ],
      },
      {
        title: "What each party should expect",
        paragraphs: [
          "IBKT undertakes to provide its agreed services with reasonable skill and care. As a volunteer-run organisation, we work within our available resources. No particular rehoming outcome or timeframe can be guaranteed.",
          "Both parties are committed to the IBKT Gold Standard for Rehoming and Placement, including responsible rehoming and lifetime safeguarding.",
          "You remain responsible for the costs associated with each cat, including relevant care, veterinary treatment, relocation and other expenses, as set out in the agreement.",
          "If a cat is withdrawn after adoption or transport arrangements have begun, costs already incurred or committed may be payable.",
          "IBKT retains 100% of adoption fees to support its operations, responsible rehoming programme and wider animal welfare objectives.",
          "Where fundraising support is agreed and legally permitted, campaigns are managed through IBKT's approved channels. Existing funds must be disclosed, duplicate fundraising avoided and expenditure supported by appropriate invoices. Rescuers must not collect donations or make financial commitments on behalf of IBKT without the required authorisation.",
          "Each fundraising campaign will have a defined purpose and target. Surplus or unused funds may be redirected towards IBKT's wider objectives, subject to applicable law, platform terms and donor restrictions. Fundraising targets are not guaranteed.",
          "The agreement also sets out requirements for confidentiality, personal data, use of photographs and other materials, publicity, professional conduct and communication with adopters.",
        ],
      },
      {
        title: "A clear and flexible framework",
        paragraphs: [
          "Either party may end the agreement by giving 30 days' written notice. Immediate termination is available for a material breach, with a 10-day opportunity to remedy a non-material breach where it can be resolved.",
          "The welfare of cats already in IBKT's care and any existing commitments must be appropriately safeguarded when a partnership ends.",
          "The agreement is governed by the laws of England and Wales. Disputes are addressed first through good-faith discussions, followed by mediation and, if necessary, LCIA arbitration seated in the Dubai International Financial Centre (DIFC).",
        ],
      },
      {
        title: "Our shared aim",
        paragraphs: [
          "Our aim is simple: to combine your knowledge and care for the cats you rescue with IBKT's standards, structure and rehoming network, giving vulnerable cats the best possible opportunity to find permanent homes.",
          "Every rescue deserves a safe landing.",
        ],
      },
    ],
    disclaimer:
      "This summary is an introduction only. It is not a substitute for the agreement. Please read the full agreement, including its Schedules, carefully before signing. The full agreement governs our relationship.",
  },
  points: [
    { id: "standards", text: "Standards and disclosure: I agree to follow the IBKT Gold Standard and provide complete, accurate and up-to-date medical, behavioural and welfare information about every cat I submit." },
    { id: "exclusivity", text: "Exclusivity: I understand that IBKT exclusively coordinates adoption enquiries and rehoming arrangements for cats formally enrolled in its programme." },
    { id: "placement", text: "Placement decisions: I understand and accept the respective decision-making responsibilities of IBKT and the rescuer for initial and subsequent placements." },
    { id: "financial", text: "Financial responsibilities: I understand my financial obligations and acknowledge that IBKT retains 100% of adoption fees." },
    { id: "fundraising", text: "Fundraising: I agree to comply with IBKT's fundraising requirements where fundraising support is agreed and legally permitted." },
    { id: "conduct", text: "Professional conduct and confidentiality: I agree to uphold the professional conduct, confidentiality, data protection and communication requirements of our partnership." },
    { id: "safeguarding", text: "Lifetime safeguarding: I understand IBKT's commitment to lifetime safeguarding and the arrangements for cats requiring subsequent care or rehoming." },
    { id: "full-agreement", text: "I confirm that I have read, understood and agree to the full IBKT Rescue Partner Onboarding & Collaboration Agreement, including its Schedules." },
  ],
};

const DAY_MS = 24 * 60 * 60 * 1000;

// A number of days from the environment, so it can be changed on the server
// without a new release. A missing or invalid value gives the default.
function daysFromEnv(name, fallback) {
  const days = Number(process.env[name]);

  return (Number.isFinite(days) && days > 0 ? days : fallback) * DAY_MS;
}

// RESCUER_AGREEMENT_LINK_DAYS: how long the link to the agreement works (default 14).
export const agreementLinkMs = () => daysFromEnv("RESCUER_AGREEMENT_LINK_DAYS", 14);

// RESCUER_SIGNUP_LINK_DAYS: how long the sign-up link works after signing (default 14).
export const signupLinkMs = () => daysFromEnv("RESCUER_SIGNUP_LINK_DAYS", 14);

const FILE_URL = new URL(`../../public/${AGREEMENT.file}`, import.meta.url);
let fileHash;

// The agreement PDF as bytes, or null when the file is not on the server.
export function agreementFileBuffer() {
  try {
    return fs.readFileSync(FILE_URL);
  } catch {
    return null;
  }
}

// A fingerprint (SHA-256) of the agreement PDF, saved with each signature to
// show which file was signed. Null when the file is not on the server.
export function agreementFileHash() {
  if (fileHash === undefined) {
    try {
      fileHash = crypto.createHash("sha256").update(fs.readFileSync(FILE_URL)).digest("hex");
    } catch {
      fileHash = null;
    }
  }

  return fileHash;
}
