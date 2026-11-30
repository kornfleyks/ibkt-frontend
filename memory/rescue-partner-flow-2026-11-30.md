---
name: rescue-partner-flow-2026-11-30
description: Section 1 of Mia's 30 Nov brief (rescuer joins) built but not committed: Super Admin approves, no password on the form, IBKT-branded emails, Decline, invite existing rescuer
metadata:
  type: project
---

Built 2026-11-30 from section 1 of Mia's brief (file `30 Nov_Oriel what Mia wants, what's built, what's next.docx` in the project root folder; text is read by unzipping `word/document.xml`, pandoc is not installed). Not committed or pushed yet. Browser not tested; server logic tested against the live database with a made-up address and the rows deleted.

New flow: Wix request, call, Super Admin sends the agreement (or declines), partner signs (every point must be ticked), form "Become a Rescue Partner" with no password, application stays Pending, Super Admin approves on the Applications tab, approval email with single-use login link, partner creates a password. Stages on the Wix list: Applied, Agreement sent, Signed, Approved, Active (signed in at least once), Declined. Details are in `docs/rescuer-agreement.md` and the top of `docs/rescuer-onboarding.md`. This replaces the 2026-11-24 automatic approval.

Decisions the user made (do not re-ask): "Mia" means Super Admin only (`requireSuperAdmin` in `server/auth.js`, so the developer account can approve too); build the partner dashboard with the cat count, the rehomed count and a "tasks owed" placeholder; include "Invite existing rescuer" (makes a `wix_rescuer_submissions` row with form name "Invited by IBKT").

Other facts:
- Every email now sends from "Itty Bitty Kitty Tails" with replies to info@ittybittykittytails.com (default in `server/mail/mailgunClient.js`, so the account, foster and cat invite emails changed sender too). HTML wrapper and signature are in `server/mail/ibktEmail.js` and `ibktSignature.js`. Other emails still end with the text "Oriel" in their own wording and are not rewritten.
- The signed copy attaches a generated one-page PDF (`signedAgreementPdf.js`) and the agreement PDF. The agreement points and PDF are still placeholders until the client sends the final text.
- New columns on `wix_rescuer_submissions` (declined_at, declined_by_name, decline_email_status, decline_email_error) were added to the live database and to `databaseSchema.js`.
- Settings to add on Render and in the local `.env`: `WIX_PACK_EMAIL_ENABLED`, `WIX_PACK_URL`, `WIX_PACK_PASSWORD`, `WIX_PACK_BOOKING_URL` (the pack email did not arrive in Mia's test because sending was not switched on), optionally `MAIL_FROM_ADDRESS` and `MAIL_REPLY_TO`. The pack password comes from Mia's brief and must never be written into code, docs or memory.
- Wording of the decline emails and the pack email is a draft: the client's forms document (Form A) was not available.

The password reset email was moved from Jotform to Mailgun the same day ([[forgot-password-via-jotform]]).

**Not done:** removing the test requests and the duplicate Sara Capesciotti on the Wix list (needs the user's approval, live data); the `support@ittybittykittytails.co.uk` entry in `SUPER_ADMIN_EMAILS` (a login identity, left as it is); the label overlap bug on "Type your full name" was fixed by turning autocomplete off, which is a guess and needs a look in a browser.

**Why:** Mia's brief is the reference for scope from now on ([[rescuer-onboarding-design]]).
**How to apply:** when sections 2 and later are built, keep the sender and signature rules above, and keep `server/assistant/guide/32-rescue-partners.md` in step with the screens.
