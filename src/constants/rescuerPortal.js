// The rescuer portal's limits (docs/rescuer-onboarding.md), shared by the
// Add Cat page (checks files as they are chosen) and the server (enforces
// them): per-cat caps keep uploads from filling Monday's file storage.
const MB = 1024 * 1024;

export const PORTAL_FILE_RULES = {
  // The listing check needs at least 6 photos (constants/catReadiness.js), so a few more are allowed.
  photos: { label: "Photos", max: 10, maxBytes: 10 * MB, extensions: ["jpg", "jpeg", "png", "gif", "webp", "heic"], accept: "image/*" },
  videos: { label: "Videos", max: 5, maxBytes: 20 * MB, extensions: ["mp4", "mov", "m4v", "webm"], accept: "video/*" },
  medicalDocuments: { label: "Vet reports and other documents", max: 5, maxBytes: 10 * MB, extensions: ["pdf", "jpg", "jpeg", "png", "doc", "docx"], accept: ".pdf,.jpg,.jpeg,.png,.doc,.docx" },
  // Every page of the cat's passport that has details (Form B).
  passportFile: { label: "Passport pages", max: 5, maxBytes: 10 * MB, extensions: ["pdf", "jpg", "jpeg", "png"], accept: ".pdf,.jpg,.jpeg,.png" },
};

// The type chosen for a document when it is added (client brief, 2 Dec 2026): a passport page is kept in the cat's Passport
// File, which "Passport file uploaded" of the listing check counts, and a vet report or another document in Medical Documents.
export const DOCUMENT_TYPES = [
  { value: "passport", label: "Passport pages", kind: "passportFile" },
  { value: "vetReport", label: "Vet report", kind: "medicalDocuments" },
  { value: "other", label: "Other document", kind: "medicalDocuments" },
];

// The kinds a document type is kept as, and the kinds that are chosen by type instead of a button of their own.
export const DOCUMENT_KINDS = ["passportFile", "medicalDocuments"];

// How many cats one rescuer may add in a day.
export const NEW_CATS_PER_DAY = 20;

// Where a rescuer is told to turn for a change (they can't edit cats).
export const PORTAL_CONTACT_EMAIL = "info@ittybittykittytails.com";

// The first problem with `file` for `kind` (a PORTAL_FILE_RULES key), or null.
export function fileProblem(kind, file) {
  const rule = PORTAL_FILE_RULES[kind];
  const extension = file.name.split(".").pop()?.toLowerCase();

  if (!rule.extensions.includes(extension)) return `"${file.name}" isn't an allowed file type (${rule.extensions.join(", ")}).`;
  if (file.size > rule.maxBytes) return `"${file.name}" is larger than ${rule.maxBytes / MB} MB.`;

  return null;
}
