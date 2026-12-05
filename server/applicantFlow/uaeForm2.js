import { ACTIVE_APPLICATIONS } from "../../src/constants/boards/activeApplications.js";
import { UAE_FULL_FORM } from "../../src/constants/forms/uaeForm2.js";
import { updateItem, fieldsFromMondayValues } from "../database/boardStore.js";
import { clearCache } from "../mondayCache.js";
import { saveAppSubmission, processSubmission } from "../jotform/receive.js";
import { toJotformAnswers } from "../publicForms/toJotformAnswers.js";
import { emailReferees, notifyReferees, refereeText } from "./form2.js";

// Applies the UAE version of Form 2 (src/constants/forms/uaeForm2.js, the tightened UAE Adoption Form & Agreement) to its
// application. The answers are put into the UAE form's Jotform shape, with the name and email from the application (the
// form no longer asks for them) and the application's id, and applied by the UAE handler, so the Emirates ID goes to
// the Admin-only ID Documents column and the signed agreement sets Signed Contract Received, as for the old form. Then
// the referees' emails (which the old form never asked for) are written with their names and each referee is emailed.
// Resolves to { referees: { sent, failed } }.

const A = ACTIVE_APPLICATIONS.COLUMNS;
const TABLE = "applications";
const REFEREE_COLUMNS = { 1: A.REFEREE_1, 2: A.REFEREE_2, 3: A.REFEREE_3 };

// The referees as the UK Form 2 names them, from this form's keys.
export function refereeAnswersOf(answers) {
  return Object.fromEntries(
    [1, 2, 3].flatMap((slot) => [
      [`referee${slot}Name`, answers[`reference${slot}`]],
      [`referee${slot}Email`, answers[`reference${slot}Email`]],
      [`referee${slot}Phone`, answers[`reference${slot}Phone`]],
      [`referee${slot}Relationship`, ""],
    ]),
  );
}

export async function applyUaeForm2({ application, answers }) {
  const applicationId = String(application.id);
  const [first, ...rest] = String(application.name ?? "").trim().split(/\s+/);
  const full = { ...answers, fullName: { first: first ?? "", last: rest.join(" ") }, email: application.email };
  const saved = await saveAppSubmission({ formId: UAE_FULL_FORM.formId, answers: toJotformAnswers(UAE_FULL_FORM, full, { applicationId }) });

  await processSubmission(saved);

  // The UAE handler writes only the first two referees, without their emails: write all three with them.
  const referee = refereeAnswersOf(answers);
  const values = Object.fromEntries([1, 2, 3].map((slot) => [REFEREE_COLUMNS[slot], refereeText(referee, slot) || undefined]).filter(([, value]) => value !== undefined));

  try {
    await updateItem(TABLE, applicationId, { fields: await fieldsFromMondayValues(TABLE, values) });
    clearCache([ACTIVE_APPLICATIONS.BOARD_ID]);
  } catch (err) {
    console.error(`UAE Form 2: application ${applicationId} saved, but its referees weren't written.`, err.message);
  }

  const referees = await emailReferees(application, referee);

  notifyReferees(application, referees);

  return { referees };
}
