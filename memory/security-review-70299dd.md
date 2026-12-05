---
name: security-review-70299dd
description: Open findings of the security review of commit 70299dd (rescuer joins flow, IBKT emails, password reset via Mailgun) and the earlier advert approval findings; none fixed yet
metadata:
  type: project
---

Reviewed 2026-11-30 by two background reviewers (server slice and browser slice) and each finding checked against the code by me. No high findings. Nothing here is fixed yet. The user has not chosen what to fix.

**Medium**
1. Admins can still add a rescuer directly. `POST /api/admin/rescuers` (Add Rescuer) and `POST /api/admin/rescuers/:userId/resend-link` in `server/rescuerOnboarding/routes.js` still use `requireAdmin`. Add Rescuer creates the login and sends the approval email without an agreement or Mia's approval, so it bypasses the rule that only a Super Admin approves. Proposed fix: both routes `requireSuperAdmin`, and hide the Add Rescuer button for Admins.

**Low**
2. Decline and approve at the same moment: `requestOf` in `server/rescuerAgreement/routes.js` reads `declined_at` before `issueAgreement` inserts, so a request can be declined and also get an agreement. Fix: check `declined_at is null` inside the insert in `server/rescuerAgreement/store.js`.
3. No duplicate check on `POST /api/admin/rescuer-invitations`: the same email can be invited many times. Fix: refuse an email that already has an open request or application.
4. `EMAIL_PATTERN` accepts commas, semicolons and angle brackets, which Mailgun may read as several recipients. Only a Super Admin can reach it. Fix: reject `,`, `;`, `<`, `>` in addresses (agreement, onboarding and reset routes).
5. Link codes (agreement and form) sit in the page address, so a Referer header could pass them to another site. Fix: a no-referrer policy on those pages.
6. `WixRescuerRequests.jsx` shows the raw email provider error to Admins. Minor. Fix: a generic message, detail in the server log.

**Informational:** the pack password is one shared secret sent to everyone who submits the Wix form (as Mia's pack already worked); rotate it if the pack is sensitive. The password reset flow has no regression: single use, 15 minutes, Active accounts only, no enumeration, rate limited. The rescuer and foster set-password pages call the same confirm endpoint as the staff reset page.

**Still open from the advert approval review (commit 9d9862f):** a race can bypass the approved lock (fix idea: approved row always wins in `latestDraft` and the approve query); Approve locks whatever is newest and not the text the Admin saw (fix idea: send the draft id with Approve); free-text cat fields can carry phone numbers and emails to Claude; cat text can contain `</cat_details>`. Mia's 30 Nov brief changes the lock design: a Super Admin may reopen an approved advert and only Mia approves, so decide that first.

**Why:** the security review is mandatory after substantial commits, and the user asked for the findings to be kept in memory.
**How to apply:** when the user picks fixes, change the code and the Postman, docs and Queenie guide together. Standing rule [[security-tasks-go-to-client-review]]: security findings also belong on /client-review as items of category security. They were not added there yet. Related: [[rescue-partner-flow-2026-11-30]]

**Update 2026-12-05:** the advert findings in this note (the approval lock race, Approve not tied to the draft id, free-text cat fields and `<cat_details>` tags going to Claude) were reworked by the advert rebuild (`docs/cat-adverts.md`): there is no lock, Approve is tied to the exact draft id and is Mia only, and names of people are removed from free text before it is sent. The free text itself still goes to Claude, with the instruction to treat it as data. The Add Rescuer bypass (medium) and the low findings are still open.
