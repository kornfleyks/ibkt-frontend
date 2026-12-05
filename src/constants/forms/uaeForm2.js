import { UAE_ADOPTION_FORM } from "./uaeAdoptionForm.js";
import { form2ExtraErrors } from "./applicationForm2.js";

// Adopter Form 2, the UAE version: the "UAE Adoption Form & Agreement" tightened as the client forms document asks
// (2 Dec 2026). It keeps the Emirates ID, the questions that are new after Call 2, the references and the agreement with
// its signature, and drops everything Form 1 already asked (name, address, phones, household, pets, accommodation,
// reasons, preferences) plus what the document removes (the time of night to call, the cat food brand, rescue
// information). The wording of the questions that remain is the UAE form's own, and the agreement is unchanged.
//
// It is opened from the same emailed link as the UK version (the page picks the version from the applicant's country). A
// submission is converted to the UAE form's Jotform shape, with the name and email put in from the application, and
// applied by the UAE handler, so the signed agreement still sets Signed Contract Received
// (server/applicantFlow/uaeForm2.js).

const KEEP = new Set([
  "emiratesIdFront",
  "emiratesIdBack",
  "birthDate",
  "employer",
  "vetFeesReimbursement",
  "movingSoon",
  "movingPlans",
  "leavingUaePlans",
  "relocationBudget",
  "plansToDeclaw",
  "chiefResponsibility",
  "medicalBudget",
  "holidayPlans",
  "fleaPrevention",
  "veterinarian",
  "behaviourFix",
  "behaviourFixOther",
  "housebreakingFix",
  "housebreakingFixOther",
  "homeVisits",
  "crueltyCharge",
  "crueltyDetails",
  "whereCatEats",
  "whereCatSleeps",
  "referencesNote",
  "anythingElse",
  "vetCosts",
  "agreement",
  "adopterSignature",
  "adopterName",
  "adopterSignedOn",
]);

// Mia's wording rules: licensing is registering the microchip, housebreaking is the litter tray, vacation is holiday.
const REWORD = {
  housebreakingFix: { label: "What would you try if litter tray accidents continue after the first week (tick all that apply)?" },
  holidayPlans: { label: "What are your plans for the cat when you go on holiday?" },
};

// The references: name and relationship, phone and now an email, so Oriel can email each referee itself.
const referenceQuestions = [1, 2, 3].flatMap((slot) => {
  const original = UAE_ADOPTION_FORM.pages.flatMap((page) => page.questions).find((question) => question.key === `reference${slot}`);

  return [
    { ...original, required: true },
    { qid: String(139 + slot), key: `reference${slot}Phone`, type: "phone", label: `Reference ${slot}: phone`, required: true },
    { qid: String(170 + slot), key: `reference${slot}Email`, type: "email", label: `Reference ${slot}: email`, required: true },
  ];
});

const referenceKeys = new Set([1, 2, 3].flatMap((slot) => [`reference${slot}`, `reference${slot}Phone`]));

const pages = UAE_ADOPTION_FORM.pages
  .map((page) => ({
    ...page,
    questions: page.questions.flatMap((question) => {
      if (question.key === "referencesNote") return [question, ...referenceQuestions];
      if (referenceKeys.has(question.key)) return [];
      if (!KEEP.has(question.key)) return [];

      return [{ ...question, ...(REWORD[question.key] ?? {}) }];
    }),
  }))
  .filter((page) => page.questions.length > 0);

export const UAE_FORM2 = {
  key: "details-uae",
  formId: UAE_ADOPTION_FORM.formId,
  applicationIdQid: UAE_ADOPTION_FORM.applicationIdQid,
  title: "Your adoption details and agreement",
  heading: "Your adoption details and agreement",
  submitLabel: "Send my details and sign",
  successMessage: "Thank you! We have your details and your signed agreement. We are emailing your three references now. When they have replied, one of our volunteers will be in touch.",
  pages,
  extraErrors: (answers) => {
    // The same rules as the UK version for the referees, with this form's keys.
    const mapped = {};

    [1, 2, 3].forEach((slot) => {
      mapped[`referee${slot}Email`] = answers[`reference${slot}Email`];
      mapped[`referee${slot}Relationship`] = "";
    });
    mapped.ownEmail = answers.ownEmail;

    const errors = form2ExtraErrors(mapped);

    const result = Object.fromEntries(Object.entries(errors).filter(([key]) => key.endsWith("Email")).map(([key, message]) => [key.replace("referee", "reference"), message]));

    // A no is required, as in the UK version.
    if (answers.plansToDeclaw && answers.plansToDeclaw !== "No") result.plansToDeclaw = "We can only adopt to people who will not declaw.";

    return result;
  },
};

export const UAE_FORM2_QUESTIONS = pages.flatMap((page) => page.questions);

// The questions of the whole UAE form, to turn a submission into the shape its handler reads.
export const UAE_FULL_FORM = { ...UAE_ADOPTION_FORM, questions: UAE_ADOPTION_FORM.pages.flatMap((page) => page.questions) };
