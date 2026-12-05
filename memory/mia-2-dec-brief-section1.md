---
name: mia-2-dec-brief-section1
description: Mia's 2 Dec 2026 "what to build next" document for sections 1 and 2, and what of section 1 was built on 2026-12-05 and what is still open
metadata:
  type: project
---

Mia and Claude tested sections 1 and 2 on the 30 Nov build. Her list is in `2 Dec_Oriel sections 1 and 2 what to build next (tested 2 Dec 2026).docx` in the project root (text is read by unzipping `word/document.xml`). The document contains the pack password in plain text, so never copy it anywhere.

Built on 2026-12-05 (section 1, not committed yet): button renamed "Send agreement"; "speaking with us" in the agreement email; signed-copy email has a "Continue your form" button; email buttons Deep Rose #B9524F; IBKT logo (`src/assets/brand/ibkt-logo.png`, from the brand guidelines pptx, `IbktMark.jsx`) instead of the Oriel seal on the agreement page and form, and no "Approved by Mia" or "Powered by Oriel" there; form has three steps (the Agreement step and second typed name are gone, one tick "Everything I've told you is accurate"), "Do you have fosters" and "A little about your rescue work", a draft privacy notice, "Save draft" kept on the server in `rescuer_agreements.form_draft`; Phone shows the required star; the email is filled in on the Rescue Partner sign-in page after the password is set (the password-reset confirm route now returns the email); "Rescue Partner" wording in the sign-in page, the form link, the invite button and dialog, the Wix tab subtitle and the Applications tab (the "approved automatically" text and the "wording" label are removed); sticky name and buttons columns on the Applications table; bells for a new Wix request and a signed agreement (`server/notifySuperAdmins.js`, new notification types "Rescue Partner Request" and "Agreement Signed", created on the Monday board on first use).

**Not done and needs the user:**
- Moving Oriel to an IBKT address (for example oriel.ittybittykittytails.com) and a friendlier sender (for example hello@mg.ittybittykittytails.com): needs DNS records from Mia in Wix and a Render setting (`MAIL_FROM_ADDRESS`, `APP_BASE_URL`), and a hosting decision for the frontend.
- Deleting the test requests ("bill kifo", "test 1", Mia's tests) and the duplicate Sara Capesciotti from the Wix list: live data, needs approval.
- The label-over-text fix (label stays above the box when it has text) is in `PreAdoptionQuestion.jsx` and `CatFormFields.jsx`. I could not reproduce Mia's overlap in a browser, so ask her to check City and Personality again.
- The privacy notice text and the "Do you have fosters" and rescue-work questions are drafts until Mia's forms document (Form A) is read. The decline email and the pack email wording are also drafts.
- Section 2 is not started from this document (Form B with drafts, foster form 2.1a, advert lock removal and seven controls, check-ins, move-in of 33 cats, bonded pairs of up to 3, UK dates, left menu order, file viewer).

**Why:** Mia's documents are the reference for scope ([[rescue-partner-flow-2026-11-30]], [[rescuer-onboarding-design]]).
**How to apply:** keep `server/assistant/guide/32-rescue-partners.md` and `docs/rescuer-agreement.md` in step with these screens.
