import { PRE_ADOPTION_FORM_ID } from "../../src/constants/forms/preAdoptionForm.js";
import { requireApplicationAccess } from "../applicationAccess.js";
import { answer } from "../httpAnswer.js";
import { isDatabaseEnabled } from "../database/db.js";
import { getFormAnswers } from "../preAdoption/answersStore.js";
import { FORM2_FORM_ID } from "../applicantFlow/form2.js";
import { flagsFrom } from "./rules.js";

// The flags of an application (rules.js), worked out from the answers saved with it, so a flag follows the answers
// and is never stored. For whoever can open the application (Admins and its Case Owner).
//
//   GET /api/applications/:id/flags     { flags: [{ key, title, detail, source }] }

export async function applicationFlags(applicationId) {
  if (!isDatabaseEnabled()) return [];

  const [form1, form2] = await Promise.all([getFormAnswers(applicationId, PRE_ADOPTION_FORM_ID), getFormAnswers(applicationId, FORM2_FORM_ID)]);

  return flagsFrom({ form1: form1?.answers ?? null, form2: form2?.answers ?? null });
}

export function registerApplicationFlagRoutes(app, { requireAuth }) {
  app.get(
    "/api/applications/:id/flags",
    requireAuth,
    requireApplicationAccess("flags"),
    (req, res) => answer(res, (async () => ({ flags: await applicationFlags(req.params.id) }))(), "Application flags"),
  );
}
