import { notifySuperAdmins } from "../notifySuperAdmins.js";
import { NOTIFICATIONS_STATUS_OPTIONS } from "../../src/constants/statuses/notificationsStatuses.js";

// The bell for Mia when a new Rescue Partner request arrives from Wix. `saved`
// is what insertSubmission resolved to ({ id, name }). Never throws.
export function notifyNewRequest(saved) {
  return notifySuperAdmins({
    type: NOTIFICATIONS_STATUS_OPTIONS.TYPE.RESCUER_REQUEST,
    message: `New Rescue Partner request from ${saved.name}`,
    actor: { id: "wix", name: "Wix form" },
    target: { boardId: "wix_rescuer_submissions", itemId: saved.id, name: saved.name },
    link: "/rescuers?tab=requests",
  });
}
