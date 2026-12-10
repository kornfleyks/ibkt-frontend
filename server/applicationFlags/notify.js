import { NOTIFICATIONS_STATUS_OPTIONS } from "../../src/constants/statuses/notificationsStatuses.js";
import { notifySuperAdmins } from "../notifySuperAdmins.js";
import { LINK_ACTOR } from "../applicantFlow/common.js";

// Tells the Super Admins (Mia) when a form has just arrived with an answer that is flagged (rules.js). Called once for
// each form, when it is applied, so a flag is never announced twice. Never throws. { id, name } is the application.
export function notifyFlags(application, flags) {
  if (!flags.length) return;

  notifySuperAdmins({
    type: NOTIFICATIONS_STATUS_OPTIONS.TYPE.APPLICATION_UPDATE,
    message: `${application.name}: ${flags.map((flag) => flag.title.toLowerCase()).join(" and ")} to check against the IBKT requirements.`.slice(0, 255),
    actor: LINK_ACTOR,
    target: { boardId: "applications", itemId: String(application.id), name: application.name },
    link: `/active-applications/${application.id}`,
  });
}
