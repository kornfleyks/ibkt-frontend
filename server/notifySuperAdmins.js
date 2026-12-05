import { getUserDirectory } from "./auth.js";
import { createNotification } from "./notifications.js";
import { isSuperAdminRole } from "../src/constants/roles.js";

// A bell notification for every Active Super Admin (Mia), for a step that needs
// her. { type, message, actor, target, link } are createNotification's fields
// without the recipient. Never throws: what the notification is about is
// already saved.
export async function notifySuperAdmins({ type, message, actor, target, link }) {
  try {
    const recipients = (await getUserDirectory()).filter((user) => isSuperAdminRole(user.role) && user.accountStatus === "Active");

    for (const recipient of recipients) {
      createNotification({ recipientId: recipient.id, type, message, actor, target, link });
    }
  } catch (err) {
    console.error(`Couldn't notify the Super Admins (${type}).`, err.message);
  }
}
