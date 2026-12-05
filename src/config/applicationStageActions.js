import { CheckCircleIcon, CancelIcon, PlayCircleIcon } from "../components/icons";
import { ACTIVE_APPLICATIONS_STATUS_OPTIONS } from "../constants/statuses/activeApplicationsStatuses";
import { isSuperAdminRole } from "../constants/roles";
import { approvalProblems } from "../constants/applicationPipeline";

const { ADOPTION_STAGE } = ACTIVE_APPLICATIONS_STATUS_OPTIONS;

const REJECT = {
  stage: ADOPTION_STAGE.REJECTED_APPLICATION,
  label: "Reject",
  color: "error",
  icon: CancelIcon,
  confirmTitle: "Reject this application?",
};

// Stage transitions offered in the application workspace header, keyed by
// the application's current Adoption Stage. `blockedReason` returns why the
// buttons are disabled for this application, or null when they're allowed.
// An action may also have its own `blockedReason(application, user)` and a
// `confirmDetail(application)` sentence for the confirmation. Approve is for the
// Super Admin only, once a cat is matched and the references are back (the server
// checks the same rules, applications.js approvalRefusal).
// Stages not listed here show no buttons.
export const APPLICATION_STAGE_ACTIONS = {
  [ADOPTION_STAGE.NEW_APPLICATION]: {
    actions: [
      {
        stage: ADOPTION_STAGE.ACTIVE_APPLICATION,
        label: "Mark Active",
        color: "primary",
        icon: PlayCircleIcon,
        confirmTitle: "Mark this application as active?",
      },
      REJECT,
    ],
    blockedReason: (application) =>
      application.caseOwnerId ? null : "Assign a Case Owner on the Overview tab before moving this application on.",
  },
  [ADOPTION_STAGE.ACTIVE_APPLICATION]: {
    actions: [
      {
        stage: ADOPTION_STAGE.APPROVED_APPLICATION,
        label: "Approve",
        color: "success",
        icon: CheckCircleIcon,
        confirmTitle: "Approve this application?",
        confirmDetail: (application) =>
          `${application.linkedCatName || "The matched cat"} will be marked as Adopted. Only approve when you are happy with the call notes, the home video and the references.`,
        blockedReason: (application, user) => {
          if (!isSuperAdminRole(user?.role)) return "Only a Super Admin can approve an application. Mia sees it in Ready for Mia.";

          const problems = approvalProblems(application);

          return problems.length > 0 ? problems.join(" ") : null;
        },
      },
      REJECT,
    ],
    // For Reject only: Approve has its own reasons above.
    blockedReason: (application) =>
      application.linkedCatIds.length === 0
        ? "Link a cat to this application on the Matching page before rejecting it."
        : null,
  },
};
