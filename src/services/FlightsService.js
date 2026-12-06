import { serverGet, serverPost } from "./MondayService";
import { readAuth } from "./authStorage";

// Flights and flight day (server/flights/routes.js, docs/flights.md): the staff screens, the Rescue Partner's countdown, and the
// pages a person opens from an emailed link (no sign-in).
const SERVER_URL = import.meta.env.VITE_SERVER_URL;

// ---- staff (Admins)

// { flights: [summary], waiting: [{ catId, catName, applicationId, adopterName, reason, since }] }
export const getFlights = () => serverGet("/api/flights");
export const getEligibleCats = () => serverGet("/api/flights/eligible-cats");
export const createFlight = (input) => serverPost("/api/flights", input);

// { flight, cats: [card] }
export const getFlight = (id) => serverGet(`/api/flights/${id}`);

// { view, dateChanged, asked }
export const changeFlight = (id, changes) => serverPost(`/api/flights/${id}`, changes);
export const addCatsToFlight = (id, catIds) => serverPost(`/api/flights/${id}/cats`, { catIds });
export const removeCatFromFlight = (id, catId) => serverPost(`/api/flights/${id}/cats/${catId}/remove`, {});

// { sent, failed, noEmail, view }
export const sendFlightDate = (id, again = false) => serverPost(`/api/flights/${id}/send-date`, { again });

// { view, emails }. status: booked | departed | landed | cancelled
export const setFlightStatus = (id, status) => serverPost(`/api/flights/${id}/status`, { status });

// { emails: { sent, failed, noEmail }, view }. kind: guide | details | departed | landed | briefing
export const sendFlightDayEmails = (id, kind) => serverPost(`/api/flights/${id}/emails/${kind}`, {});

// { sent, failed, needRegion, view }
export const sendCollectionForms = (id) => serverPost(`/api/flights/${id}/collection`, {});

// action: "send" (email the form) or "set" (type the adopter's choice). Resolves to the flight view.
export const collectionForApplication = (id, applicationId, body) => serverPost(`/api/flights/${id}/applications/${applicationId}/collection`, body);

// step: vet | crate | ministry | bringer | dropoff. Resolves to the flight view.
export const setCatStep = (id, catId, step, value = null, undo = false) => serverPost(`/api/flights/${id}/cats/${catId}/step`, { step, value, undo });

// The sheet for the transport agent, downloaded with the sign-in (a plain link cannot carry it).
export async function downloadFlightSheet(id) {
  const token = readAuth()?.token ?? null;
  const response = await fetch(`${SERVER_URL}/api/flights/${id}/export.csv`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });

  if (!response.ok) {
    const result = await response.json().catch(() => ({}));

    throw new Error(result.error || "The sheet could not be downloaded.");
  }

  const disposition = response.headers.get("Content-Disposition") ?? "";
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `flight-${id}.csv`;
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");

  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

// An application's flight for the Travel tab: { flight, cats: [card], waiting }.
export const getApplicationFlight = (applicationId) => serverGet(`/api/applications/${applicationId}/flight`);

// ---- Rescue Partner: their own cat

// { onFlight, flight?, items?, ministry?, bringer?, dropoffAt?, ready?, proposal?, collection?, waiting? }
export const getCountdown = (catId) => serverGet(`/api/rescuer-portal/cats/${encodeURIComponent(catId)}/flight`);
export const setCountdownStep = (catId, step, value = null, undo = false) => serverPost(`/api/rescuer-portal/cats/${encodeURIComponent(catId)}/flight/step`, { step, value, undo });

// ---- the emailed links

async function readResult(response) {
  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(result.error || "Request failed.");

    error.status = response.status;
    throw error;
  }

  return result;
}

const postPublic = (kind, code, body) =>
  fetch(`${SERVER_URL}/api/public/${kind}/${encodeURIComponent(code)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(readResult);

// answer: "yes" | "no". Resolves to { state, answer? }.
export const answerFlightDate = (code, answer) => postPublic("flight-date", code, { answer });
export const answerCollection = (code, choice, note = "") => postPublic("collection", code, { choice, note });
export const confirmHandOver = (code) => postPublic("drop-off", code, {});
