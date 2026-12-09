import { IBKT_SIGNATURE_HTML } from "./ibktSignature.js";

// The look of every email IBKT sends from Oriel (client brief, 29 Nov 2026): an
// HTML email on Cream with Midnight text and a Deep Rose button, ending with
// "The IBKT team" and the team signature, plus a plain-text copy.
//
// ibktEmail({ paragraphs, button, afterButton }) resolves to { html, text }.
//   paragraphs   text before the button, one string per paragraph
//   button       { label, url }, a list of them, or omitted; the HTML shows buttons, never raw links
//   afterButton  text after the button, one string per paragraph
//   blocks       a list after the paragraphs and before the buttons, for an email that is a list (the daily list of a Rescue Partner):
//                { heading } a heading, or { title, lines, button } an entry with a bold title, short lines and a button
//   signedBy     a person's first name: the email ends "Sarah, for the IBKT team" (emails to applicants)
// Everything is escaped, so a name or a reason typed by a person cannot add markup.

const CREAM = "#fbf6ee";
const MIDNIGHT = "#3c3446";
// Deep Rose with white text: the lighter Coral was hard to read (client, 2 Dec 2026).
const DEEP_ROSE = "#B9524F";
const SIGN_OFF = "The IBKT team";
const PLAIN_SIGNATURE = "Itty Bitty Kitty Tails\ninfo@ittybittykittytails.com\nittybittykittytails.com";

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const paragraphHtml = (text) => `<p style="margin:0 0 16px 0;font-size:15px;line-height:1.55;color:${MIDNIGHT}">${escapeHtml(text).replace(/\n/g, "<br>")}</p>`;

function buttonHtml({ label, url }) {
  return `<p style="margin:8px 0 20px 0"><a href="${escapeHtml(url)}" style="display:inline-block;background-color:${DEEP_ROSE};color:#ffffff;font-size:15px;font-weight:bold;padding:12px 24px;border-radius:24px;text-decoration:none">${escapeHtml(label)}</a></p>`;
}

function blockHtml(block) {
  if (block.heading) return `<p style="margin:20px 0 8px 0;font-size:13px;font-weight:bold;letter-spacing:0.06em;text-transform:uppercase;color:${DEEP_ROSE}">${escapeHtml(block.heading)}</p>`;

  return (
    `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px 0;border:1px solid #e7dccd;border-radius:8px;background-color:#ffffff"><tr><td style="padding:12px 14px">` +
    `<p style="margin:0 0 4px 0;font-size:15px;line-height:1.4;font-weight:bold;color:${MIDNIGHT}">${escapeHtml(block.title)}</p>` +
    (block.lines ?? []).map((line) => `<p style="margin:0 0 4px 0;font-size:14px;line-height:1.5;color:${MIDNIGHT}">${escapeHtml(line)}</p>`).join("") +
    (block.button ? buttonHtml(block.button).replace('margin:8px 0 20px 0', 'margin:10px 0 0 0') : "") +
    `</td></tr></table>`
  );
}

function blockText(block) {
  if (block.heading) return block.heading.toUpperCase();

  return [block.title, ...(block.lines ?? []), ...(block.button ? [`${block.button.label}: ${block.button.url}`] : [])].join("\n");
}

export function ibktEmail({ paragraphs = [], button = null, afterButton = [], signedBy = null, blocks = [] }) {
  const signOff = signedBy ? `${String(signedBy).replace(/\s+/g, " ").trim().slice(0, 40)}, for the IBKT team` : SIGN_OFF;
  const buttons = [].concat(button ?? []);
  const html =
    `<!DOCTYPE html><html><body style="margin:0;padding:0;background-color:${CREAM}">` +
    `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${CREAM}"><tr><td align="center" style="padding:24px 12px">` +
    `<table width="560" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px;font-family:Arial,Helvetica,sans-serif"><tr><td style="padding:0 0 8px 0">` +
    paragraphs.map(paragraphHtml).join("") +
    blocks.map(blockHtml).join("") +
    buttons.map(buttonHtml).join("") +
    afterButton.map(paragraphHtml).join("") +
    paragraphHtml(signOff) +
    `</td></tr><tr><td style="padding-top:8px">${IBKT_SIGNATURE_HTML}</td></tr></table></td></tr></table></body></html>`;

  const text = [...paragraphs, ...blocks.map(blockText), ...buttons.map((item) => `${item.label}: ${item.url}`), ...afterButton, signOff, PLAIN_SIGNATURE].join("\n\n");

  return { html, text };
}
