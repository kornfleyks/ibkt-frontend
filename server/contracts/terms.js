// The Pet Adoption Agreement of Itty Bitty Kitty Tails Ltd. (client brief, 30 Nov 2026, row 4.1).
//
// The terms are copied word for word from the two Jotform contract forms (England and Wales 203072984903054, Scotland
// 220265883187362), which are identical except for the last clause. Only the characters that Jotform's data had lost were
// restored (the pound sign and the quotation marks). Mia checks the wording, so a spelling slip of the original is kept
// as it was until she changes it here. Two cats use the same terms, with both cats in the first clause.
//
// The bank details and the agency's contact details are never in this file: they are settings of the server
// (server/contracts/settings.js), because they are financial data.

export const LAWS = {
  england_wales: {
    label: "England and Wales",
    clause: "This Agreement is subject to English Law and the courts of England and Wales shall have exclusive jurisdiction.",
  },
  scotland: {
    label: "Scotland",
    clause: "This Agreement is subject to Scottish Law and the courts of Scotland shall have exclusive jurisdiction.",
  },
};

export const LAW_KEYS = Object.keys(LAWS);
export const MAX_CATS = 2;

const COMPANY = "Itty Bitty Kitty Tails Ltd.";

// The sentence that names the cat or cats. `cats` is [{ name, catCode, microchip }], one or two. The draft has no microchip
// number at all (client decision of 9 Dec 2026), so a cat without one is named by its Oriel ID only.
function petsClause(cats, { draft = false } = {}) {
  const named = cats.map((cat) => {
    const name = cat.catCode ? `${cat.name} (Oriel ID ${cat.catCode})` : cat.name;

    return draft ? name : `${name}, microchip number: ${cat.microchip || "not recorded"}`;
  });

  return `${named.join(", and ")}, hereafter will be referred to as "The Pet" or "Pet".`;
}

// The clauses after the fee, in the order of the form. `adopter` is the adopter's full name.
function clauses(adopter, law) {
  const A = adopter;

  return [
    `${A} hereafter will be referred to as "adopter"`,
    `${A} agrees to keep and take good care of the pet in the most possible safe and humane manner and shall treat as a family pet and companion.`,
    `${A} understands that pets require to have appropriate food, water, shelter and medical care for the duration of its life and shall ensure they are properly taken care of and will nourish them to the best of their allowed capacity.`,
    `${A} understands his/her responsibility to become familiar with The UK Animal Welfare Act 2006 and other laws relating to licensing and animal welfare and shall abide by them.`,
    `${COMPANY} will transfer registration for the pet within 28 days of this agreement. It is under the discretion of Itty Bitty kitty Tails Ltd. to extend this period should it be necessary.`,
    `The pet's microchip will have the ${COMPANY}'s contact information (address, phone number, or email address). ${A} understand's their contact information will be added by ${COMPANY} to microchip information. ${A} agree not to remove or alter ${COMPANY}'s contact information from the Pet's microchip. In the event the microchip stops working (backs out after implantation, microchip cannot be found with microchip scanner) ${A} agrees to notify ${COMPANY} without delay so that a new microchip can be implanted and re-registered.`,
    `${A} agrees to allow ${COMPANY} to conduct a home visit at any given time. In the event the home is deemed unsuitable for the Pet, ${A} understands that this is a material breach of the agreement and agrees to surrender back to ${COMPANY}`,
    `${A} acknowledge failure to comply with any of the adoption contract requirements constitutes grounds for ${COMPANY} to deem this contract in breach and reclaim the adopted pet. ${COMPANY} will provide Adopter of written notice to his/her last known address in the event it believes any term or condition of this Agreement has been breached. ${A} agrees to voluntarily surrender the pet to ${COMPANY} upon receipt of such notice, making no charges of any nature for licensing, care, food, or any other services, food, or any other services.`,
    `${A} acknowledge that breach of this agreement will result in travel costs, court costs and attorney fees payable by me if legal action or travel is necessary for ${COMPANY} to recover the Pet. ${A} understands that Pet has intrinsic value and is not replaceable, so if Pet is altered in any way prohibited, euthanized, lost or otherwise unable to be returned to ${COMPANY} due to the negligence or intent of Adopter to circumvent ${COMPANY}'s right to re-possess Pet, ${A} will be in breach of this agreement and will be subject to pay liquidated damages to the Rescue in the amount of £2,500.00 because the parties hereby agree that the ${COMPANY}'s damages are difficult to ascertain and quantify due to the numerous hours of volunteer resources put into in providing me with a pet. ${A} further agree to pay all attorney's fees and costs and actual damages incurred as a result of the breach.`,
    `${A} acknowledge ${COMPANY} shall be entitled to all attorney fees and costs incurred in any legal action brought by either party as a result of my adoption of Pet or any alleged breach of any of the terms of this agreement.`,
    `In case of incapacity to continue to care for the pet, it shall be the responsibility of ${A} to inform the previous owner or the rescuer, ${COMPANY} for such incapacity, and by which the former owner or the rescuer shall have the right to exercise their retained Right of First Refusal in the opportunity to reclaim the pet. In which event the pet must transfer full ownership back to ${COMPANY}`,
    `If the pet is lost or stolen then you must inform ${COMPANY} immediately and ensure proper channels of reporting your pet lost or stolen are carried out. If in the event of neglect, ${COMPANY} retains the right to revoke all rights of the animal back from ${A}/the adopter.`,
    "The parties understand that there are no guarantees or warranties concerning the behaviour, health or temperament of the pet. Any damages or injuries caused by the actions of the pet shall be borne by the Adopter.",
    "The parties declare that they enter into this contract voluntarily, without any hesitation or have not been induced or coerced.",
    "Should any of the provisions of this Agreement be held invalid, such invalidity shall apply only to the said invalid provision and the remaining provisions shall continue to remain valid and enforceable.",
    "No modification or alteration to any part of this contract shall be considered as having been made unless executed in writing and duly signed by the parties.",
    "If in the event the adoption is unsuccessful, 50% (fifty percent) of the adoption fee will be non-refundable.",
    LAWS[law].clause,
  ].filter(Boolean);
}

// The paragraphs about the fee. `bank` is { name, accountName, accountNumber, sortCode }.
function feeParagraphs(fee, bank) {
  return [
    { text: `An adoption fee of £${fee} will be collected from the adopter at the time of adoption.` },
    { text: "For international adoptions, this fee is only payable once the cat has successfully cleared customs and received. A local VAT maybe applicable to be paid at the collection of £30 which your representative will advise you about in advance." },
    { kv: [["Bank", bank.name], ["Account Number", bank.accountNumber], ["Sort Code", bank.sortCode], ["Account Name", bank.accountName]] },
    { text: "Please send a screenshot or proof of payment, without this the payment can not be traced in case of an error." },
    { text: "*** CONTRACT IS VOID WITHOUT PROOF THAT ALL ADOPTION FEES ARE PAID IN FULL***", bold: true },
  ];
}

// The whole agreement as blocks for the PDF writer (contracts/pdf.js) and for the signing page:
//   { law, fee, adopter: { name, email, phone, address }, agency: { email, phone, address }, cats: [{ name, catCode, species,
//     breed, microchip, dateOfBirth, sex, description, tests: [[label, result]], other }], bank, draft }
// `draft` leaves the microchip number out completely: it is on the final contract only (client decision of 9 Dec 2026).
// Returns { title, blocks }. Throws for a law or a number of cats the contract does not cover.
export function contractDocument({ law, fee, adopter, agency, cats, bank, draft = false }) {
  if (!LAWS[law]) throw new Error("Unknown law.");
  if (cats.length < 1 || cats.length > MAX_CATS) throw new Error(`The contract covers one or two cats, not ${cats.length}.`);

  const blocks = [
    { type: "h2", text: "Adopter" },
    { type: "kv", rows: [["Name of Adopter", adopter.name], ["Email of Adopter", adopter.email], ["Phone Number of Adopter", adopter.phone], ["Address of Adopter", adopter.address]].filter(([, value]) => value) },
    { type: "h2", text: "Adoption Agency Details" },
    { type: "kv", rows: [["Agency", COMPANY], ["Email", agency.email], ["Phone Number", agency.phone], ["Address", agency.address]].filter(([, value]) => value) },
  ];

  cats.forEach((cat, index) => {
    blocks.push({ type: "h2", text: cats.length === 1 ? "Animal Information" : `Animal Information (Pet ${index + 1})` });
    blocks.push({
      type: "kv",
      rows: [
        ["Species", cat.species],
        ["Pet Name", cat.name],
        ["Oriel ID", cat.catCode],
        ["Breed", cat.breed],
        ["Microchip Number", draft ? "" : cat.microchip],
        ["Date of Birth (estimated)", cat.dateOfBirth],
        ["Sex", cat.sex],
        ["Description", cat.description],
      ].filter(([, value]) => value),
    });
    blocks.push({ type: "h3", text: cats.length === 1 ? "Medical Information" : `Medical Information (Pet ${index + 1})` });
    blocks.push({ type: "table", header: ["Medical test or vaccination", "Recorded"], rows: cat.tests });

    if (cat.other) blocks.push({ type: "p", text: `Other conditions that the pet has or any other medical information that the adopter should know about: ${cat.other}` });
  });

  blocks.push({ type: "h2", text: "Terms of this Agreement" });

  for (const part of feeParagraphs(fee, bank)) {
    if (part.kv) blocks.push({ type: "kv", rows: part.kv });
    else blocks.push({ type: "p", text: part.text, bold: part.bold });
  }

  blocks.push({ type: "p", text: petsClause(cats.map((cat) => ({ name: cat.name, catCode: cat.catCode, microchip: cat.microchip })), { draft }) });

  for (const text of clauses(adopter.name, law)) blocks.push({ type: "p", text });

  return { title: "Pet Adoption Agreement", blocks };
}
