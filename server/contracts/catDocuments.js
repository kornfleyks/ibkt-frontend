import { linksFor } from "../catFiles.js";

// The cat documents that go with the contract emails (client decision of 9 Dec 2026; the user decided on 11 Dec 2026 which
// email carries which):
//   draft   the vet reports (the cat's Medical Documents)
//   final   the passport pages (the cat's Passport File), which show the microchip number like the final contract does
// A document that is missing is not mentioned in the email. Staff see which cat has none before they send it (documentsState).

const KIND_OF_STEP = { draft: "medicalDocuments", final: "passportFile" };
const LABEL_OF_KIND = { medicalDocuments: "vet reports", passportFile: "passport pages" };

// Mailgun takes 25 MB for a whole message. The contract PDF and the email itself need some of it.
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
const CONTENT_TYPES = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", heic: "image/heic", webp: "image/webp", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };

const filesOf = (cat, kind) => cat[kind] ?? [];

// What the step would attach, before it is sent: { label, cats: [{ name, count }], missing: [cat names] }.
export function documentsState(cats, step) {
  const kind = KIND_OF_STEP[step];

  return {
    label: LABEL_OF_KIND[kind],
    cats: cats.map((cat) => ({ name: cat.name, count: filesOf(cat, kind).length })),
    missing: cats.filter((cat) => filesOf(cat, kind).length === 0).map((cat) => cat.name),
  };
}

// A file name that tells the adopter which cat and what it is: "Luca-vet-report-1.pdf".
function attachmentName(cat, kind, index, file, extension) {
  const catPart = String(cat.name ?? "cat").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 30) || "cat";
  const what = kind === "passportFile" ? "passport" : "vet-report";
  const ext = extension || String(file.name ?? "").split(".").pop() || "pdf";

  return `${catPart}-${what}-${index + 1}.${ext.toLowerCase()}`;
}

// The attachments of the step for the email: { attachments: [{ filename, data, contentType }], skipped: [file names] }.
// A file that cannot be downloaded, or that would make the email too large, is skipped and logged: the contract is sent
// without it, and the warning tells staff.
export async function contractAttachments(cats, step) {
  const kind = KIND_OF_STEP[step];
  const files = cats.flatMap((cat) => filesOf(cat, kind).map((file, index) => ({ cat, file, index })));

  if (files.length === 0) return { attachments: [], skipped: [] };

  const links = await linksFor([...new Set(files.map(({ file }) => String(file.assetId)))]).catch((err) => {
    console.error("Contract: couldn't get the links of the cat documents.", err.message);

    return {};
  });
  const attachments = [];
  const skipped = [];
  let total = 0;

  for (const { cat, file, index } of files) {
    const link = links[String(file.assetId)];

    try {
      if (!link?.url) throw new Error("no download link");

      const response = await fetch(link.url);

      if (!response.ok) throw new Error(`download failed (${response.status})`);

      const data = Buffer.from(await response.arrayBuffer());

      if (total + data.length > MAX_TOTAL_BYTES) throw new Error("the email would be too large");

      total += data.length;
      attachments.push({ filename: attachmentName(cat, kind, index, file, link.extension), data, contentType: CONTENT_TYPES[String(link.extension ?? "").toLowerCase()] ?? "application/octet-stream" });
    } catch (err) {
      console.error(`Contract: cat ${cat.id} file ${file.assetId} was not attached: ${err.message}.`);
      skipped.push(file.name || `${cat.name} file ${index + 1}`);
    }
  }

  return { attachments, skipped };
}
