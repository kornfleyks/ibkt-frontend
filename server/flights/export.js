// The export for a transport agent (docs/flights.md): one row for each cat of a flight, as a CSV that opens in Excel or Google
// Sheets. The agents' own layouts are not known yet, so this is one plain sheet with everything an agent usually asks for, and a
// Missing column that says what is not filled in for that cat, so Mia sees the gaps before it is sent.

export const EXPORT_COLUMNS = [
  "Flight",
  "Flight date",
  "Arrival date",
  "Flight number",
  "From",
  "To",
  "Cat",
  "Cat ID",
  "Sex",
  "Breed",
  "Colour",
  "Date of birth",
  "Microchip number",
  "Passport complete",
  "Crate size",
  "Crate weight",
  "Weight unit",
  "Brought by",
  "Rescue Partner",
  "Adopter",
  "Adopter email",
  "Adopter phone",
  "Adopter address",
  "Adopter country",
  "Collection",
  "Missing",
];

const has = (value) => Boolean(String(value ?? "").trim()) && String(value).trim() !== "N/A";

// What is not filled in for the cat, as short phrases.
export function gapsOf({ flight, cat, application, travel, collectionLabel }) {
  const chip = /\d{5,}/.test(String(cat.microchipNumber ?? "").replace(/\s+/g, ""));

  return [
    !flight.flightDate && "flight date",
    !flight.flightNumber && "flight number",
    !has(flight.departureAirport) && "departure airport",
    !has(flight.arrivalAirport) && "arrival airport",
    !chip && "microchip number",
    !cat.passportComplete && "passport",
    !has(travel?.crateSize) && "crate size",
    !has(travel?.crateWeight) && "crate weight",
    !has(application?.email) && "adopter email",
    !has(application?.phone) && "adopter phone",
    !has(application?.address) && "adopter address",
    !collectionLabel && "collection choice",
  ].filter(Boolean);
}

// The row of a cat. `details` holds the records: { flight, cat, application, travel, prep, collectionLabel }.
export function exportRow(details) {
  const { flight, cat, application, travel, prep, collectionLabel } = details;
  const bringer = { rescuer: "Rescue Partner", foster: "Foster", agent: "Agent collects" }[prep?.bringer] ?? "";
  const cells = {
    Flight: flight.name,
    "Flight date": flight.flightDate ?? "",
    "Arrival date": flight.arrivalDate ?? "",
    "Flight number": flight.flightNumber,
    From: flight.departureAirport,
    To: flight.arrivalAirport,
    Cat: cat.name,
    "Cat ID": cat.catCode ?? "",
    Sex: cat.gender ?? "",
    Breed: cat.breed ?? "",
    Colour: cat.colour ?? "",
    "Date of birth": cat.dateOfBirth ?? "",
    "Microchip number": has(cat.microchipNumber) ? cat.microchipNumber : "",
    "Passport complete": cat.passportComplete ? "Yes" : "No",
    "Crate size": travel?.crateSize ?? "",
    "Crate weight": travel?.crateWeight ?? "",
    "Weight unit": travel?.crateWeight ? (travel.weightUnit ?? "") : "",
    "Brought by": bringer,
    "Rescue Partner": cat.rescuer && cat.rescuer !== "N/A" ? cat.rescuer : "",
    Adopter: application?.name ?? "",
    "Adopter email": application?.email ?? "",
    "Adopter phone": application?.phone ?? "",
    "Adopter address": [application?.address, application?.city, application?.country].filter(has).join(", "),
    "Adopter country": application?.country ?? "",
    Collection: collectionLabel ?? "",
    Missing: gapsOf(details).join("; "),
  };

  return EXPORT_COLUMNS.map((column) => cells[column]);
}

// A cell as CSV text. A cell that starts with =, +, - or @ would be run as a formula by a spreadsheet, so it gets a quote in
// front (a cat or an adopter name is typed by other people).
function cell(value) {
  let text = String(value ?? "");

  // A phone number such as +44 7700 900123 starts with a plus and is plain digits, so it is left as it is.
  if (/^[=+\-@\t\r]/.test(text) && !/^\+?[\d\s()-]+$/.test(text)) text = `'${text}`;

  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows) {
  // The byte order mark makes Excel read the file as UTF-8, so accents in names survive.
  return `\uFEFF${[EXPORT_COLUMNS, ...rows].map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}
