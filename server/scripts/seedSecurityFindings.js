// One-off: seeds the review_items punch-list (server/reviewItems/,
// src/pages/ReviewItems) with the findings of the security review of the
// 2026-11-24 commits (shareable Add Cat form, invitations, Wix receiver,
// automatic rescuer approval). They are internal to-dos: none was fixed yet.
// Safe to re-run: an item with the same title is left alone, not duplicated.
//
//   node scripts/seedSecurityFindings.js
import "dotenv/config";
import { query, closeDatabase } from "../database/db.js";
import { createReviewItem } from "../reviewItems/store.js";

const ITEMS = [
  {
    priority: "medium",
    title: "Security: rescuer accounts are created without email verification",
    detail:
      "A new rescuer application is approved automatically with the password chosen on the form, and the page signs the rescuer in. The email address is never confirmed, so anyone can create an account for another person's address and block the real owner from registering. The reply also differs when the email already has an account (approved or pending), which shows whether an email is registered. Possible fix: keep the account inactive until an emailed link is used, and give the same reply in every case. This reverses the decision to sign the rescuer in immediately and needs the email service.",
  },
  {
    priority: "medium",
    title: "Security: invitation emails can be sent to any address",
    detail:
      "A rescuer can send up to 20 invitations a day to any email address from the organisation's mail domain. There is no cap per recipient and no global daily cap. The risk grows because rescuer accounts are created without email verification. Possible fix: cap invitations per sender, per recipient and per day, and consider limiting invitations to Admins and approved rescuers.",
  },
  {
    priority: "medium",
    title: "Security: a shared link can link a cat to any foster",
    detail:
      "On a link made for a foster, the person types an email. If it matches an Active or Not yet registered foster, the cat is linked to that foster without their consent. The form can also create Not yet registered foster records with names and emails chosen by the submitter, and a later foster application reuses such a record. Possible fix: staff confirm a link that comes from a public submission, or an existing foster is not linked automatically.",
  },
  {
    priority: "low",
    title: "Security: the foster lookup on the shared link reveals which emails are fosters",
    detail:
      "Anyone holding a foster link can test about 60 emails every 10 minutes, and the lookup does not use up the link. The reply says whether the email is a foster and whether the record is active. Submitting the cat also answers differently for a foster who is not active. Possible fix: return the same reply in every case, or count lookups per link and stop after a few.",
  },
  {
    priority: "low",
    title: "Security: the public file upload is read into memory before the link is checked",
    detail:
      "The upload route for a shared link accepts a file of up to 20 MB before it looks up the link, so a caller with random codes can use server memory. Many addresses or parallel uploads make this worse. Possible fix: check the link before the upload is read, and lower the size limit for this route.",
  },
  {
    priority: "low",
    title: "Security: the raw mail error can show in the invitation dialog",
    detail:
      "When an invitation email fails, the dialog can show the error text from the mail service, which may reveal provider details to any rescuer. Possible fix: show a fixed message and keep the detail in the server log.",
  },
  {
    priority: "low",
    title: "Security: the shared link code is part of the web address",
    detail:
      "The code in /add-cat/<code> stays in browser history and in server and proxy logs, and can travel in the Referer header. Possible fix: send a no-referrer policy for the page, and keep this path out of access logs.",
  },
  {
    priority: "low",
    title: "Security: the Wix webhook secret is part of the web address and the size check is partial",
    detail:
      "The secret in the address can appear in logs on both sides, which follows the Jotform and Monday convention. Wix's help article for the Send HTTP request action does not mention headers or signing. The 100 KB size check only works when the request declares its size, otherwise the global 2 MB limit applies. Possible fix: use a long random secret, replace it if it is exposed, keep the path out of logs, and use a header if Wix supports one.",
  },
  {
    priority: "low",
    title: "Security: the upload content checks can be bypassed",
    detail:
      "The file checks look for the VBA macro stream in older Word and Excel files, so Excel 4 macros pass. A PDF is checked only for its header, so a PDF with JavaScript passes. The text check covers only the first 4096 bytes. The code says it is a mitigation, not a virus scan. Possible fix: accept the risk, add virus scanning, or stop accepting .doc and .xls files.",
  },
];

for (const item of ITEMS) {
  const { rows } = await query("select 1 from review_items where title = $1", [item.title]);

  if (rows.length > 0) {
    console.log(`Already there: ${item.title}`);
    continue;
  }

  await createReviewItem({ category: "internal", ...item });
  console.log(`Added: ${item.title}`);
}

await closeDatabase();
process.exit(0);
