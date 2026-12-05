import { serverGet, serverPost } from "./MondayService";

// The going-home side of an adoption (server/goingHome/routes.js, docs/going-home.md): the Rescue Partner's checklist,
// crate training and going-home list, the staff view of the same, and the foster's page (no sign-in).
const SERVER_URL = import.meta.env.VITE_SERVER_URL;

// ---- Rescue Partner: their own cat

const rescuerBase = (catId) => `/api/rescuer-portal/cats/${encodeURIComponent(catId)}/going-home`;

// { active, catName, flight, dueDate, items, missing, crate, list, reminders }. `active: false` before the adoption is confirmed.
export const getGoingHome = (catId) => serverGet(rescuerBase(catId));
export const startCrateTraining = (catId, note = "") => serverPost(`${rescuerBase(catId)}/crate`, { note });
export const saveGoingHomeList = (catId, answers) => serverPost(`${rescuerBase(catId)}/list`, { answers });
export const sendListToFoster = (catId, name, email) => serverPost(`${rescuerBase(catId)}/send-to-foster`, { name, email });
export const confirmGoingHomeList = (catId) => serverPost(`${rescuerBase(catId)}/confirm`, {});

// ---- staff: an application

const staffBase = (applicationId) => `/api/applications/${applicationId}/going-home`;

// { approved, cats: [the same view] }
export const getApplicationGoingHome = (applicationId) => serverGet(staffBase(applicationId));
export const saveStaffGoingHomeList = (applicationId, catId, answers) => serverPost(`${staffBase(applicationId)}/${catId}/list`, { answers });
export const sendGoingHomeListToAdopter = (applicationId, catId, message = "") => serverPost(`${staffBase(applicationId)}/${catId}/send`, { message });
export const remindRescuer = (applicationId, catId) => serverPost(`${staffBase(applicationId)}/${catId}/remind`, {});

// ---- the foster

async function readResult(response) {
  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(result.error || "Request failed.");

    error.fields = result.fields;
    error.status = response.status;
    throw error;
  }

  return result;
}

const fosterUrl = (code) => `${SERVER_URL}/api/public/going-home/${encodeURIComponent(code)}`;

export async function submitFosterList(code, answers, website = "") {
  return readResult(await fetch(fosterUrl(code), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers, website }) }));
}
