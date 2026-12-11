---
name: feedback-sections-3-4-2026-12-11
description: Mia's test report on sections 3 and 4 (tested 9 Dec 2026): fixes and her decisions, being built from 2026-12-11; plan, user decisions and progress
metadata:
  type: project
---

Source: "Oriel sections 3 and 4 what's left (tested 9 Dec 2026).docx" in the parent folder. Its "Screening and AI" part was already built in commit 603fb78 (see [[mia-screening-answers-2026-12-10]]). The rest is built in four groups.

**User decisions (2026-12-11)**
- Matching: a separate options list (new table). Linked Cat keeps meaning the chosen cat or pair. Choosing moves it to Linked Cat, reserves it and releases the other options.
- Privacy tick: "I have read IBKT's privacy policy." with the link https://www.ittybittykittytails.com/privacy-policy, followed by the short line that calls are transcribed and AI helps review. Same on Form 1, Form 2 and the referee form.
- Database: Claude may run server/scripts/databaseSchema.js once the changes are built (only adds tables and columns).
- Home type choices on Form 1: House, Flat, Studio flat.
- Contract attachments: the draft email attaches the vet reports only, the final email attaches the passport pages. A missing document is never mentioned in the email; staff see a warning before sending.

**Groups and progress**
1. Emails and the blocking fix: Email applicant after Approve (fix 12), preview with a personal note, wording of the video and Form 2 emails, checklist email with no flight date (not a reminder, sent when a partner is linked after approval), reminder count includes the button, bell for Mia on a Form 1 application. Status: built 2026-12-11, not run. New column going_home.manual_reminders_sent (button reminders kept apart from the timed schedule). formatDate now accepts ISO strings (the root cause of the empty dates). The Landed email text was done here too.
2. Small fixes: Existing pets without past cats, Form 2 card date, catio wording, Flat, "Rescue Partner" status text, fee as GBP, Case Owner list staff only, privacy tick. Status: built 2026-12-11. The catio wording was already fixed in 603fb78. The privacy tick is in src/constants/forms/privacyTick.js; the UAE Form 2 (built from the Jotform UAE form with question numbers) was not changed. Existing applications keep past cats in Existing Pets (no backfill).
3. AI and workflow: Queenie gets which cats, open to others and commitment; Brief for Mia uses the matched cat; Call 2 pack shows reference flags; Approve and pipeline hold for Call 2 required without Call 2 and for a video not approved. Status: built 2026-12-11. Every review kind now reads the Form 1 answers (FORM1_SENT). "Call 2 happened" means Call 2 has a date or a summary. The pack no longer shows the older AI recommendation, risk score, sentiment or concerns.
4. Mia's decisions: Status: built 2026-12-11. Draft contract has the Oriel ID and no microchip (final keeps it). Cat documents attached through server/contracts/catDocuments.js (20 MB cap). Home video: up to 3 videos on one link, counted in applicant_links.files_received, and Send (POST /api/public/home-video/:code/done) closes the link. Matching: table application_match_options and server/matchOptions/; the old direct match in MatchingService.js was removed; Approve also needs exactly one cat or one whole bonded group (matchProblems in server/applications.js). The Landed email was done in group 1.

Schema script run on the local .env database on 2026-12-11: the new columns and table exist, and every new SQL statement passed EXPLAIN. Not tried in a browser yet, not committed yet.

Not changed on purpose: the daily limit of 6 emails per address (Mia, 10 Dec).

**How to apply:** update the status of each group here as it is built. See [[open-questions-2026-12-06]].
