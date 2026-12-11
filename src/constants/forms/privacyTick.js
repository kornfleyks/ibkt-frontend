// The privacy tick of the adopter forms (Form 1, Form 2) and the referee form (client test of 9 Dec 2026): "I have read
// IBKT's privacy policy." with a link to the policy. The user decided on 11 Dec 2026 to keep the short line about call
// transcripts and AI after it on the adopter forms, so applicants are still told about both.
//
// The label stays plain text, so Preview and the saved answers show it as before. The form draws `link.text` inside the
// label as a link to `link.url` (PreAdoptionQuestion, type "confirm").

export const PRIVACY_POLICY_URL = "https://www.ittybittykittytails.com/privacy-policy";

const LINK = { text: "privacy policy", url: PRIVACY_POLICY_URL };

// For the adopter forms. `qid` is given for Form 1, whose questions keep a question number.
export function adopterPrivacyTick({ qid, mustBeYesMessage }) {
  return {
    ...(qid ? { qid } : {}),
    key: "privacyAgree",
    type: "confirm",
    label: "I have read IBKT's privacy policy. Our calls with you are transcribed, and your application is reviewed with the help of AI, but a person always decides.",
    link: LINK,
    mustBeYes: true,
    mustBeYesMessage,
    required: true,
  };
}

// For the referee form.
export const REFEREE_PRIVACY_TICK = {
  key: "privacyAgree",
  type: "confirm",
  label: "I have read IBKT's privacy policy.",
  link: LINK,
  mustBeYes: true,
  mustBeYesMessage: "Tick this to send your reference.",
  required: true,
};
