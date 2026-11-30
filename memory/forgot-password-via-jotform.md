---
name: forgot-password-via-jotform
description: Forgot Password decisions - reset emails were sent through a hidden Jotform form until 2026-11-30, now through Mailgun from IBKT
metadata:
  type: project
---

**Changed 2026-11-30:** reset emails no longer go through Jotform. `server/passwordReset/sender.js` now sends through Mailgun with the shared IBKT email layout (`server/mail/ibktEmail.js`), from "Itty Bitty Kitty Tails", and files the send on the Activity Log and email log. The link opens `/reset-password` for staff, `/rescuer/set-password` for a Rescuer and `/foster/set-password` for a Foster, which also fixes the old problem of a rescuer landing on the staff reset page. Needs Mailgun and `APP_BASE_URL` on the server. Client reason: Mia's brief (1.6) says password resets must not depend on Jotform once it is retired. Not yet sent for real from a browser; `JOTFORM_RESET_FORM_ID` and its line in `.env.example` are no longer used and can be removed.

Unchanged rules from the first design (2026-09-30):
- Codes expire after 15 minutes, single use, only a hash stored in the Users board Password Reset Token/Expiry columns.
- Only Active accounts get emails, max one per 15 min (a new code only once the stored one expired). An unsent code is cleared so a retry works.
- The request never says whether the email has an account.
- Delivery stays isolated in `sender.js`.

**Why:** the client is retiring Jotform and wants every automatic email from IBKT, in its voice.
**How to apply:** do not go back to Jotform for resets. Related: [[rescue-partner-flow-2026-11-30]]
