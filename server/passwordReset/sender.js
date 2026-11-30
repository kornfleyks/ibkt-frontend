import { isMailerConfigured } from "../mail/mailgunClient.js";
import { sendOrLog } from "../mail/accountEmails.js";
import { emailName } from "../mail/emailText.js";
import { ibktEmail } from "../mail/ibktEmail.js";
import { appLink } from "../mail/rescuerEmails.js";
import { RESET_CODE_TTL_MINUTES } from "./tokens.js";

// Delivers reset codes - the only file that knows how the email is sent.
//
// The email goes through the same Mailgun service as the other emails, from
// "Itty Bitty Kitty Tails" with the IBKT signature, and is filed on the
// Activity Log and the email log. It replaced the hidden Jotform form that sent
// it before (the client is retiring Jotform). The link opens the page of the
// person's own sign-in: a rescuer's or a foster's page for those roles, the
// staff reset page for everyone else.

const RESET_PAGES = { Rescuer: "/rescuer/set-password", Foster: "/foster/set-password" };
const STAFF_RESET_PAGE = "/reset-password";

export function isSenderConfigured() {
  return isMailerConfigured() && Boolean(process.env.APP_BASE_URL?.trim());
}

// user: { id, firstName, lastName, role }. Throws when the email was not sent,
// so the caller can clear the unsent code.
export async function sendResetCode({ email, code, user }) {
  const url = appLink(`${RESET_PAGES[user.role] ?? STAFF_RESET_PAGE}?code=${encodeURIComponent(code)}`);
  const { html, text } = ibktEmail({
    paragraphs: [
      `Hi ${emailName(user.firstName)},`,
      `We received a request to reset the password of your Oriel account. Use the button below to choose a new one. The link works once and for ${RESET_CODE_TTL_MINUTES} minutes.`,
    ],
    button: { label: "Choose a new password", url },
    afterButton: ["If you did not ask for this, you can ignore this email. Your password will not change."],
  });
  const userName = emailName(`${user.firstName} ${user.lastName}`);
  const { status, error } = await sendOrLog("password_reset", "Password reset email", { to: email, subject: "Reset your password", text, html }, { userId: user.id, userName });

  if (status !== "sent") throw new Error(`The reset email was not sent (${status}${error ? `: ${error}` : ""}).`);
}
