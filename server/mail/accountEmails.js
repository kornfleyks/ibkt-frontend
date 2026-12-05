import { USERS } from "../../src/constants/boards/users.js";
import { logActivity, resolveBoardName } from "../activityLog.js";
import { isDatabaseEnabled } from "../database/db.js";
import { recordSend } from "../database/emailLogStore.js";
import { sendEmail, isMailerConfigured, normalizeMessageId } from "./mailgunClient.js";

// Account lifecycle emails: registering and being approved. Fire-and-forget
// on purpose - by the time either is called the account change itself has
// already succeeded, so a Mailgun failure is logged, never surfaced to the
// caller or allowed to undo the change.
//
// Every attempt goes on the Activity Log (sent/failed/skipped, against the
// recipient) and, when the database is enabled, the email_log table - keyed
// by Mailgun's message id, so mail/webhookRoutes.js can later update it with
// what actually happened to the email (Mailgun's own dashboard only keeps
// that for a day).
const BOARD_ID = USERS.BOARD_ID;
const BOARD_NAME = resolveBoardName(BOARD_ID);

const ACTION_TYPES = { sent: "Email Sent", failed: "Email Failed", skipped: "Email Skipped" };

function describe(status, { subject, to, error }) {
  switch (status) {
    case "sent":
      return `Sent "${subject}" to ${to}.`;
    case "skipped":
      return `"${subject}" to ${to} was skipped - Mailgun isn't configured.`;
    default:
      return `Failed to send "${subject}" to ${to}: ${error}`;
  }
}

// `target` overrides what the Activity Log entry is filed against (default:
// the recipient's Users item), for emails to someone with no account yet
// (mail/rescuerEmails.js). Then no user_id is kept on the email_log row.
export async function sendOrLog(kind, label, { to, subject, text, html, attachments, fromName }, { userId, userName, actorId, actorName, target }) {
  let status;
  let error;
  let messageId;

  if (!isMailerConfigured()) {
    console.warn(`${label}: Mailgun isn't configured, skipping.`);
    status = "skipped";
  } else {
    try {
      const result = await sendEmail({ to, subject, text, html, attachments, fromName });
      status = "sent";
      messageId = normalizeMessageId(result?.id);
    } catch (err) {
      console.error(`${label}: failed to send.`, err.message);
      status = "failed";
      error = err.message;
    }
  }

  logActivity({
    boardId: target?.boardId ?? BOARD_ID,
    boardName: target?.boardName ?? BOARD_NAME,
    itemId: target?.itemId ?? userId,
    itemName: userName,
    actorId: actorId ?? userId,
    actorName: actorName ?? userName,
    actionType: ACTION_TYPES[status],
    description: describe(status, { subject, to, error }),
  });

  if (isDatabaseEnabled()) {
    recordSend({
      messageId,
      userId: target ? null : userId,
      toAddress: to,
      subject,
      kind,
      status,
      error,
      sentById: actorId ?? userId,
      sentByName: actorName ?? userName,
    }).catch((err) => console.error("Email log: failed to record the send.", err.message));
  }

  // Registration/approval ignore this (fire-and-forget); sendTestEmail
  // awaits it, so the admin who triggered it learns right away whether it
  // actually went out.
  return { status, error };
}

export function sendRegistrationPendingEmail({ userId, email, firstName, lastName }) {
  const userName = `${firstName} ${lastName}`.trim();

  return sendOrLog(
    "registration_pending",
    "Registration pending email",
    {
      to: email,
      subject: "Your Oriel account is pending approval",
      text: `Hi ${firstName},\n\nThanks for registering with Oriel. Your account is pending approval from an administrator. You'll receive another email once it's approved and you can log in.\n\nOriel`,
    },
    { userId, userName },
  );
}

export function sendAccountApprovedEmail({ userId, email, firstName, lastName, actor }) {
  const userName = `${firstName} ${lastName}`.trim();

  return sendOrLog(
    "account_approved",
    "Account approved email",
    {
      to: email,
      subject: "Your Oriel account has been approved",
      text: `Hi ${firstName},\n\nGood news - your Oriel account has been approved. You can now log in.\n\nOriel`,
    },
    { userId, userName, actorId: actor?.id, actorName: actor?.name },
  );
}

// Users page > per-row actions > Send Test Email: proves the whole path
// works end to end for one real address - Mailgun accepts it, it goes on
// the Activity Log and email_log, and (once Mailgun's webhook is set up)
// email_log's row updates with whatever actually happened to it.
export function sendTestEmail({ userId, email, firstName, lastName, actor }) {
  const userName = `${firstName} ${lastName}`.trim();

  return sendOrLog(
    "test",
    "Test email",
    {
      to: email,
      subject: "Oriel test email",
      text: `Hi ${firstName},\n\nThis is a test email sent from the Users page by ${actor?.name ?? "an admin"}, to confirm email delivery is working.\n\nOriel`,
    },
    { userId, userName, actorId: actor?.id, actorName: actor?.name },
  );
}
