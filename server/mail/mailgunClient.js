// General-purpose Mailgun sender. Other features (password reset,
// notifications, etc.) send email by importing sendEmail from here instead
// of talking to Mailgun's API directly, so moving provider or domain later
// only changes this module.
//
// Currently points at the Mailgun sandbox domain, which only delivers to
// recipients authorized in the Mailgun dashboard (Sending > Domains > the
// sandbox domain > Authorized Recipients). Swapping to a verified domain
// later is an env var change, not a code change.

import Mailgun from "mailgun.js";
import FormData from "form-data";

const API_KEY = process.env.MAILGUN_API_SANDBOX_KEY;
const DOMAIN = process.env.MAILGUN_SANDBOX_DOMAIN;
const API_BASE_URL = process.env.MAILGUN_API_BASE_URL;

const client = API_KEY ? new Mailgun(FormData).client({ username: "api", key: API_KEY, url: API_BASE_URL }) : null;

export function isMailerConfigured() {
  return Boolean(API_KEY && DOMAIN);
}

// Mailgun writes a message id with angle brackets in a send response
// ("<...@domain>") but without them in its webhook events - normalized so
// mail/accountEmails.js and mail/webhookRoutes.js agree on one value to
// match a send to its later delivery events in email_log.
export function normalizeMessageId(value) {
  return String(value ?? "").replace(/[<>]/g, "");
}

// Every email comes from IBKT, never from "Oriel" or a person (client rule,
// 29 Nov 2026): the sender name is "Itty Bitty Kitty Tails", the address is
// MAIL_FROM_ADDRESS (default: the postmaster of the sending domain) and
// replies go to MAIL_REPLY_TO (default info@ittybittykittytails.com).
const SENDER_NAME = "Itty Bitty Kitty Tails";
const DEFAULT_REPLY_TO = "info@ittybittykittytails.com";

// `personName`: an email to an applicant carries the volunteer's name, "Sarah at IBKT" (client
// brief, 30 Nov 2026). The address stays the shared IBKT one.
function defaultFrom(personName) {
  const name = personName ? `${String(personName).replace(/[<>"\r\n]/g, "").trim().slice(0, 60)} at IBKT` : SENDER_NAME;

  return `${name} <${process.env.MAIL_FROM_ADDRESS?.trim() || `postmaster@${DOMAIN}`}>`;
}

// `attachments` is a list of { filename, data (Buffer), contentType }.
// Resolves to Mailgun's { id, message } - id is this send's message id, for
// recording in email_log.
export async function sendEmail({ to, subject, text, html, fromName, from = defaultFrom(fromName), replyTo = process.env.MAIL_REPLY_TO?.trim() || DEFAULT_REPLY_TO, attachments }) {
  if (!isMailerConfigured()) {
    throw new Error("Mailgun isn't configured (MAILGUN_API_SANDBOX_KEY / MAILGUN_SANDBOX_DOMAIN missing).");
  }

  if (!to || !subject || (!text && !html)) {
    throw new Error("sendEmail needs to, subject, and text or html.");
  }

  const message = { from, to, subject, text, html, "h:Reply-To": replyTo };

  if (attachments?.length) message.attachment = attachments;

  return client.messages.create(DOMAIN, message);
}
