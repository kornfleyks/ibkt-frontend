// The public forms listed on the Forms page (sidebar > Forms), where staff
// copy or open the link to send to people. To list another form, add an
// entry: `path` is the page's route in this app (no host - the page adds
// the app's own address). The four adoption forms are copies of the client's
// Jotform forms (constants/forms/publicForms.js, docs/public-forms.md), at
// /forms/<key>.
export const FORM_LINKS = [
  {
    key: "rescuer-application",
    title: "Rescuer Application",
    description: "A new rescuer applies to work with IBKT. It opens only from the sign-up link that the rescuer gets after signing the Rescuer Agreement, so this plain address does not open the form. The application waits as Pending until Mia (a Super Admin) approves it, and the partner then gets an email with a link to create their login.",
    path: "/become-a-rescuer",
  },
  {
    key: "foster-application",
    title: "Foster Application",
    description: "A new foster applies to work with IBKT: the Foster Compliance and Safeguarding Form. An Admin reviews it, then approves or rejects it.",
    path: "/become-a-foster",
  },
  {
    key: "apply",
    title: "Adoption Application (Form 1)",
    description: "The IBKT-branded first form, before Call 1: about the person, their home and their pets. It creates a new application and emails the applicant to confirm. Use this link instead of Jotform's Pre-Adoption Form.",
    path: "/forms/apply",
  },
  {
    key: "pre-adoption",
    title: "Pre-Adoption Form (old copy of Jotform, replaced by Form 1)",
    description: "The word-for-word copy of the Jotform form. It still works, but Form 1 above replaces it: send Form 1 instead.",
    path: "/forms/pre-adoption",
  },
  {
    key: "adoption-form",
    title: "Adoption Form and References (old copy of Jotform, replaced by Form 2)",
    description: "The word-for-word copy of the Jotform form. It still works, but Form 2 replaces it. Form 2 is sent from the application page (Email applicant, Send the second form), as a personal link, and it emails the referees.",
    path: "/forms/adoption-form",
  },
  {
    key: "uae-adoption-form",
    title: "UAE Adoption Form & Agreement",
    description: "The second step for applicants in the UAE, including the signed adoption agreement. It is added to the applicant's application.",
    path: "/forms/uae-adoption-form",
  },
  {
    key: "reference-check",
    title: "Reference Check",
    description: "A referee answers questions about an applicant. It is added to the applicant's application, under References.",
    path: "/forms/reference-check",
  },
];
