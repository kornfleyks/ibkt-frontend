import { NOTIFICATIONS_STATUS_OPTIONS } from "../../src/constants/statuses/notificationsStatuses.js";
import { getUserDirectory } from "../auth.js";
import { createNotification } from "../notifications.js";
import { isSuperAdminRole } from "../../src/constants/roles.js";
import { PRE_ADOPTION_FORM_ID } from "../../src/constants/forms/preAdoptionForm.js";
import { getFormAnswers } from "../preAdoption/answersStore.js";

// What the applicant routes share (docs/application-flow.md).

// The "person" that acts on an application when the applicant or a referee used an emailed link.
export const LINK_ACTOR = { id: "", name: "Applicant link" };

// True for an applicant in the United Arab Emirates, who gets the UAE version of Form 2 (with the adoption agreement).
export const isUae = (application) => /united arab emirates|^ae$/i.test(String(application.country ?? ""));

// True when the first form said the applicant rents their home, so Form 2 asks for the landlord's written permission.
// An application without first form answers (an older import) is not asked.
export async function isRenter(application) {
  const form1 = await getFormAnswers(application.id, PRE_ADOPTION_FORM_ID).catch(() => null);

  return form1?.answers?.homeTenure === "Rented";
}

export const FIRST_NAME =(fullName) => String(fullName ?? "").trim().split(/\s+/)[0] || "there";

// The actor of an email a signed-in volunteer sends: their first name is the sender name and the sign-off.
export function emailActor(user) {
  return { id: user.sub, name: `${user.firstName} ${user.lastName}`.trim(), firstName: user.firstName };
}

// A bell for the application's Case Owner and every Active Super Admin: something arrived through a link
// (a video, the second form, a reference) or a request nobody answered needs a person. Never throws.
export async function notifyApplication({ application, message }) {
  try {
    const link = `/active-applications/${application.id}`;
    const target = { boardId: "applications", itemId: String(application.id), name: application.name };
    const directory = await getUserDirectory();
    const recipients = new Set(
      directory
        .filter((user) => user.accountStatus === "Active" && (isSuperAdminRole(user.role) || String(user.id) === String(application.caseOwnerId ?? "")))
        .map((user) => String(user.id)),
    );

    for (const recipientId of recipients) {
      createNotification({ recipientId, type: NOTIFICATIONS_STATUS_OPTIONS.TYPE.APPLICATION_UPDATE, message, actor: LINK_ACTOR, target, link });
    }
  } catch (err) {
    console.error(`Application ${application.id}: couldn't send the notification.`, err.message);
  }
}
