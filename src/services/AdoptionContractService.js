import { serverGet, serverPost } from "./MondayService";

// The adoption contract of an application (server/contracts/routes.js, docs/contracts.md): the staff view and actions, and the
// page the adopter opens from the emailed link (no sign-in).
const SERVER_URL = import.meta.env.VITE_SERVER_URL;
const base = (applicationId) => `/api/applications/${applicationId}/adoption-contract`;

// { problems, cats, laws, suggestedLaw, fee, draft, final, signed }. `problems` says why a contract cannot be made yet.
export const getAdoptionContract = (applicationId) => serverGet(base(applicationId));

// kind: "draft" | "final". Resolves to { filename, pdfBase64 }. Nothing is saved or sent.
export const previewAdoptionContract = (applicationId, { kind, law, fee }) => serverPost(`${base(applicationId)}/preview`, { kind, law, fee });

// Makes the draft and emails it. Resolves to the new state, with `warning` when the PDF could not be saved on the Contracts tab.
export const sendDraftContract = (applicationId, { law, fee, message }) => serverPost(`${base(applicationId)}/draft`, { law, fee, message });

// Makes the final contract and emails the link to sign it.
export const sendFinalContract = (applicationId, { law, fee, message }) => serverPost(`${base(applicationId)}/final`, { law, fee, message });

// The PDF as a link the browser can open in a new tab.
export function openPdf({ pdfBase64 }) {
  const bytes = Uint8Array.from(atob(pdfBase64), (char) => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));

  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ---- the adopter

export async function signContract(code, signature, agree, website = "") {
  const response = await fetch(`${SERVER_URL}/api/public/contract/${encodeURIComponent(code)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ signature, agree, website }),
  });
  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(result.error || "Request failed.");

    error.fields = result.fields;
    error.status = response.status;
    throw error;
  }

  return result;
}
