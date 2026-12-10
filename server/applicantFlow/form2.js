import { ACTIVE_APPLICATIONS } from "../../src/constants/boards/activeApplications.js";
import { FORM2_QUESTIONS } from "../../src/constants/forms/applicationForm2.js";
import { isVisible } from "../../src/constants/forms/preAdoptionForm.js";
import { updateItem, fieldsFromMondayValues } from "../database/boardStore.js";
import { clearCache } from "../mondayCache.js";
import { logActivity } from "../activityLog.js";
import { copyUploads } from "../jotform/uploads.js";
import { saveFormAnswers } from "../preAdoption/answersStore.js";
import { createLink } from "../applicantLinks/store.js";
import { sendApplicantEmail } from "../mail/applicantEmails.js";
import { FIRST_NAME, LINK_ACTOR, notifyApplication } from "./common.js";
import { flagsFrom } from "../applicationFlags/rules.js";
import { notifyFlags } from "../applicationFlags/notify.js";

// Applies Form 2 (the UK "adoption details and references", applicationForm2.js) to its application:
// the ID and the proof of address go to the application's ID Documents (Admins only), the referees to
// Referee 1 to 3, the answers that have a column to their column, and every answer is kept for the
// "Form 2 answers" card. Then each referee is emailed their link. Resolves to { referees: { sent, failed } }.

export const FORM2_FORM_ID = "oriel-form-2";

const A = ACTIVE_APPLICATIONS.COLUMNS;
const TABLE = "applications";
const FILE_KEYS = ["idFront", "idBack", "proofOfAddress", "landlordPermission"];
const clean = (value) => (typeof value === "string" ? value.trim() : "");
const phoneText = (value) => (clean(value?.number) ? `${value.country ? `(${value.country}) ` : ""}${clean(value.number)}` : "");

// "Name (relationship), phone, email": the text Referee 1 to 3 hold.
export function refereeText(answers, slot) {
  const name = clean(answers[`referee${slot}Name`]);
  const relationship = clean(answers[`referee${slot}Relationship`]);

  return [name && (relationship ? `${name} (${relationship})` : name), phoneText(answers[`referee${slot}Phone`]), clean(answers[`referee${slot}Email`])].filter(Boolean).join(", ");
}

const status = (label) => (clean(label) ? { label: clean(label) } : undefined);
const longText = (text) => (clean(text) ? { text: clean(text) } : undefined);

// The columns Form 2 fills: the ones the Adoption Form filled, for the answers that are the same question.
function columnValues(answers) {
  const insurance = answers.insurance === "Yes" ? `Pet insurance: Yes${clean(answers.insuranceProvider) ? ` (${clean(answers.insuranceProvider)})` : ""}` : "Pet insurance: No";

  return {
    [A.REFEREE_1]: refereeText(answers, 1) || undefined,
    [A.REFEREE_2]: refereeText(answers, 2) || undefined,
    [A.REFEREE_3]: refereeText(answers, 3) || undefined,
    [A.AF_NEAREST_AIRPORTS]: [...(answers.nearestAirports ?? []).filter((item) => item !== "Other"), clean(answers.nearestAirportsOther)].filter(Boolean).join(", ") || undefined,
    [A.AF_CAN_AFFORD_FEE]: status(answers.canAfford),
    [A.AF_PLANS_TO_DECLAW]: status(answers.declaw),
    [A.AF_HOLIDAY_PLANS]: longText(answers.holidayPlans),
    [A.AF_MEDICAL_BUDGET]: longText(insurance),
    [A.AF_EMPLOYER]: longText(answers.employer),
    [A.AF_CHIEF_RESPONSIBILITY]: answers.chiefOwnerConfirmed === "No" ? longText(answers.chiefOwnerNote) : undefined,
  };
}

// The answers as kept for the card: files are only counted (they are in the ID Documents column).
function keptAnswers(answers, copiedCount) {
  const kept = {};

  for (const question of FORM2_QUESTIONS) {
    if (question.type === "note" || FILE_KEYS.includes(question.key) || !isVisible(question, answers)) continue;

    if (answers[question.key] !== undefined && answers[question.key] !== "") kept[question.key] = answers[question.key];
  }

  return { ...kept, filesReceived: copiedCount };
}

export async function applyForm2({ application, answers }) {
  const applicationId = String(application.id);
  const tokens = FILE_KEYS.flatMap((key) => (isVisible(FORM2_QUESTIONS.find((question) => question.key === key), answers) ? answers[key] ?? [] : []));
  const copied = await copyUploads(applicationId, A.AF_ID_DOCUMENTS, tokens);

  const values = Object.fromEntries(Object.entries(columnValues(answers)).filter(([, value]) => value !== undefined));

  await updateItem(TABLE, applicationId, { fields: await fieldsFromMondayValues(TABLE, values) });

  // From here on the application is saved: nothing may throw, or a retry would send the referees a second time.
  try {
    await saveFormAnswers({ applicationId, formId: FORM2_FORM_ID, answers: keptAnswers(answers, copied.length), createdBy: null });
  } catch (err) {
    console.error(`Form 2: application ${applicationId} saved, but its answers weren't.`, err);
  }

  clearCache([ACTIVE_APPLICATIONS.BOARD_ID]);

  notifyFlags(application, flagsFrom({ form2: answers }));

  logActivity({
    actorId: LINK_ACTOR.id,
    actorName: LINK_ACTOR.name,
    boardId: ACTIVE_APPLICATIONS.BOARD_ID,
    boardName: "Active Applications",
    itemId: applicationId,
    itemName: application.name,
    actionType: "Updated",
    description: `${application.name} sent the second form (Form 2)`,
    fieldChanged: "Form 2",
  });

  const referees = await emailReferees(application, answers);

  notifyReferees(application, referees);

  return { referees };
}

// Emails each referee their personal link. `answers` has referee1Name to referee3Email (the UK Form 2's keys; the UAE
// version maps its own). Resolves to { sent, failed }. One failure does not stop the others.
export async function emailReferees(application, answers) {
  const applicationId = String(application.id);
  const referees = { sent: 0, failed: 0 };

  for (const slot of [1, 2, 3]) {
    const email = clean(answers[`referee${slot}Email`]);

    if (!email) continue;

    try {
      const link = await createLink({ purpose: "referee", applicationId, refereeSlot: slot, email, recipientName: clean(answers[`referee${slot}Name`]), by: LINK_ACTOR });
      const result = await sendApplicantEmail({
        template: "refereeRequest",
        applicationId,
        to: email,
        fields: { refereeFirst: FIRST_NAME(answers[`referee${slot}Name`]), applicantName: application.name, code: link.code },
      });

      if (result.status === "sent") referees.sent += 1;
      else referees.failed += 1;
    } catch (err) {
      console.error(`Form 2: couldn't email referee ${slot} of application ${applicationId}.`, err.message);
      referees.failed += 1;
    }
  }

  return referees;
}

export function notifyReferees(application, referees) {
  notifyApplication({
    application,
    message: `${application.name} sent the second form. ${referees.sent} reference request${referees.sent === 1 ? "" : "s"} emailed${referees.failed ? `, ${referees.failed} could not be sent` : ""}.`.slice(0, 255),
  });
}
