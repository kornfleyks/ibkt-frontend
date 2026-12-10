import { PRE_ADOPTION_FORM_ID, PRE_ADOPTION_QUESTIONS, NOT_APPLICABLE, OTHER, FRIEND_RELATIVE, OUTDOOR_ACCESS_OPTIONS } from "./preAdoptionForm.js";

// Adopter Form 1: Application, before Call 1 (client forms document, 2 Dec 2026). A tightened,
// IBKT-branded version of the Pre-Adoption Form. It is short and about the person: everything Call 1
// and Ask Queenie need, and never ID, proof of address, references or an emergency contact. It
// creates the adopter's application.
//
// The questions that Jotform's Pre-Adoption Form also has keep its question numbers (qid) and keys,
// so the same handler applies a submission (server/jotform/handlers/preAdoption.js, formId is the
// same). The new questions have their own qids, start with "f1-", and are listed in FORM1_EXTRA_QUESTIONS:
// their answers are kept with the application's answers and shown on Preview, and the ones Call 1
// needs are also written into the summary columns (server/preAdoption/toApplication.js).
//
// The wording is a draft until Mia approves it. Rules of the forms document: cat and dog wording is
// kept but made consistent, "Licensing" is registering the microchip, "Vacation" is holiday.

export const FORM1_WORDING_VERSION = "2026-12-05-draft-1";

const YES_NO = ["Yes", "No"];
const UK_NATIONS = ["England", "Wales", "Scotland", "Northern Ireland", "Other"];

const isUk = (answers) => answers.address?.country === "GB";
const isRented = (answers) => answers.homeTenure === "Rented";

export const FORM1_PAGES = [
  {
    title: "About you",
    questions: [
      { qid: "119", key: "fullName", type: "fullName", label: "Your full name", required: true },
      { qid: "124", key: "email", type: "email", label: "Email", required: true },
      { qid: "121", key: "phone", type: "phone", label: "Mobile number", required: true },
      { qid: "f1-landline", key: "landline", type: "phone", label: "Landline (optional)" },
      { qid: "f1-workPhone", key: "workPhone", type: "phone", label: "Work phone (optional)" },
      { qid: "120", key: "address", type: "address", label: "Your home address and postcode", required: true },
      {
        qid: "f1-nation",
        key: "nation",
        type: "select",
        label: "Where in the UK do you live?",
        options: UK_NATIONS,
        showIf: isUk,
      },
      { qid: "25", key: "timeAtAddress", type: "text", label: "How long have you lived at this address?", required: true },
    ],
  },
  {
    title: "The cat you would like",
    questions: [
      {
        qid: "145",
        key: "catsInterestedIn",
        type: "textarea",
        label: "Which cat or cats are you interested in?",
        subLabel: "A few words on what attracted you to them helps your application.",
        required: true,
      },
      {
        qid: "f1-openToOthers",
        key: "openToOthers",
        type: "radio",
        label: "Are you open to other cats who might suit you better?",
        options: YES_NO,
        required: true,
      },
      { qid: "135", key: "whyAdopt", type: "textarea", label: "Why would you like to adopt a rescue cat?", required: true },
    ],
  },
  {
    title: "Your home",
    questions: [
      {
        qid: "174",
        key: "householdMembers",
        type: "textarea",
        label: "Who will live with the cat, including you?",
        subLabel: "Please list everyone with their age and relationship to you.",
        required: true,
      },
      {
        qid: "91",
        key: "familyInAgreement",
        type: "radio",
        label: "Is everyone in your household in agreement about adopting a cat?",
        options: YES_NO,
        required: true,
      },
      { qid: "131", key: "familyAgreementNotes", type: "textarea", label: "If anyone is not, please tell us more.", showIf: (answers) => answers.familyInAgreement === "No" },
      { qid: "51", key: "allergies", type: "radio", label: "Is anyone in your household allergic to animals?", options: YES_NO, required: true },
      { qid: "52", key: "allergyDetails", type: "textarea", label: "Please tell us more.", showIf: (answers) => answers.allergies === "Yes" },
      {
        qid: "180",
        key: "accommodationType",
        type: "select",
        label: "Do you live in a house or a flat?",
        options: ["House", "Apartment", "Studio Apartment"],
        required: true,
      },
      {
        qid: "167",
        key: "homeTenure",
        type: "select",
        label: "Do you rent or own your home?",
        options: ["Rented", "Owned", "Living with parents", "Shared Accommodation (HMO)"],
        required: true,
      },
      {
        qid: "f1-landlordAllows",
        key: "landlordAllows",
        type: "radio",
        label: "Does your landlord allow cats?",
        options: ["Yes", "No", "I have not asked yet"],
        required: true,
        showIf: isRented,
      },
      { qid: "182", key: "privateGarden", type: "radio", label: "Do you have a private garden?", options: YES_NO, required: true },
      {
        qid: "178",
        key: "outdoorAccess",
        type: "radio",
        label: "IBKT cats live indoors only, and a catio counts as indoors. What access to the outside would the cat have?",
        options: OUTDOOR_ACCESS_OPTIONS,
        required: true,
      },
    ],
  },
  {
    title: "Pets and daily life",
    questions: [
      {
        qid: "186",
        key: "currentPets",
        type: "textarea",
        label: "Which pets live with you now?",
        subLabel: "For each one: the type, age, whether they are neutered and how they would react to a new cat. Leave blank if you have none.",
      },
      {
        qid: "f1-pastCats",
        key: "pastCats",
        type: "textarea",
        label: "Tell us about cats you have had in the past.",
        subLabel: "For example how long you had them and what happened. Leave blank if you have not had a cat.",
      },
      {
        qid: "151",
        key: "petLostBefore",
        type: "radio",
        label: "Has a pet of yours ever gone missing or been hit by a car?",
        options: ["Yes", "No", NOT_APPLICABLE],
        required: true,
      },
      { qid: "168", key: "hoursAlone", type: "number", label: "How many hours a day would the cat be on their own?", required: true },
      { qid: "177", key: "typicalDay", type: "textarea", label: "Tell us about your typical day.", required: true },
      {
        qid: "175",
        key: "chiefCarer",
        type: "radio",
        label: "Who will have chief responsibility for the cat?",
        options: ["Myself", "My Partner", "My Parents", "My Family", OTHER],
        required: true,
      },
      { qid: "176", key: "chiefCarerOther", type: "textarea", label: "Please tell us more.", showIf: (answers) => answers.chiefCarer === OTHER },
      {
        qid: "93",
        key: "lifetimeCommitment",
        type: "radio",
        label: "Are you ready to commit to a cat for 15 to 20 years?",
        options: YES_NO,
        required: true,
      },
    ],
  },
  {
    title: "Finishing up",
    questions: [
      {
        qid: "165",
        key: "howHeard",
        type: "select",
        label: "How did you hear about us?",
        options: ["Website Enquiry", "Facebook", "Instagram", "Google", FRIEND_RELATIVE],
        required: true,
      },
      {
        qid: "189",
        key: "friendName",
        type: "text",
        label: "What is your friend's or relative's name?",
        subLabel: "We like to thank the people who spread the word.",
        showIf: (answers) => answers.howHeard === FRIEND_RELATIVE,
      },
      { qid: "200", key: "photos", type: "file", label: "Optional: photos of your home, to help your application." },
      {
        qid: "192",
        key: "contactConsent",
        type: "checkbox",
        label: "How may we contact you?",
        options: ["Email", "Phone", "Text"],
      },
      {
        qid: "f1-adult",
        key: "adultConfirmed",
        type: "confirm",
        label: "I am 18 or over.",
        mustBeYes: true,
        mustBeYesMessage: "Adopters must be 18 or over. Tick this to send your application.",
        required: true,
      },
      {
        qid: "f1-privacy",
        key: "privacyAgree",
        type: "confirm",
        label:
          "I have read how IBKT uses my details: they are used only to process my application, our calls with you are transcribed, and your application is reviewed with the help of AI, but a person always decides.",
        mustBeYes: true,
        mustBeYesMessage: "Tick this to send your application.",
        required: true,
      },
    ],
  },
];

export const FORM1_QUESTIONS = FORM1_PAGES.flatMap((page) => page.questions);

const OLD_KEYS = new Set(PRE_ADOPTION_QUESTIONS.map((question) => question.key));

// The questions only Form 1 has: they are not in the old Pre-Adoption Form.
export const FORM1_EXTRA_QUESTIONS = FORM1_QUESTIONS.filter((question) => !OLD_KEYS.has(question.key));

export const APPLICATION_FORM1 = {
  key: "apply",
  formId: PRE_ADOPTION_FORM_ID,
  title: "Adoption application",
  heading: "Apply to adopt",
  submitLabel: "Send my application",
  successMessage:
    "Thank you for applying to adopt a rescue cat! We have emailed you to confirm that we have it. We are all volunteers, so it can take a couple of days for us to get back to you.",
  pages: FORM1_PAGES,
};
