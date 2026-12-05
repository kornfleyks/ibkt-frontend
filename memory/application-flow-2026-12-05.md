---
name: application-flow-2026-12-05
description: Section 3 of Mia's 30 Nov brief (adoption pipeline) built 2026-12-05 - withdraw, Super Admin approve, pipeline, ID files, Form 1 and 2, applicant emails, links, chasing, Claude reviews, shortlist, Call 2 pack; what is left
metadata:
  type: project
---

Section 3 is the adopter journey (15 rows in Mia's "what Mia wants" list). Doc: `docs/application-flow.md` (the full description of every part). All uncommitted at the time of writing (user was offered a code review first).

Built 2026-12-05, server rules tested over HTTP against the live DB with fake auth and fake ids, never submitting to a real application; screens not tried in a browser:
- Safety and flow: Withdrawn (archive plus `application_withdrawals`), Approve only for Super Admin with a matched cat and References Submitted = Yes, Ready for Mia and Withdrawn tabs, List/Pipeline board, Admin-only ID documents (Monday proxy blanks the column).
- Forms and emails: Form 1 at `/forms/apply` (shares the Pre-Adoption handler, confirmation email), Form 2 UK at `/apply/details/:code`, referee page `/reference/:code`, home video page `/home-video/:code`, tokens in `applicant_links`, volunteer-name sender, "Email applicant" dialog, chasing every 3 days (3 reminders then Mia and the Case Owner), Jotform send button removed (webhooks kept).
- Claude (`AI_PROVIDER=claude`): application reviews with names and contacts taken out, references review, brief for Mia (kept run, shown on Ready for Mia cards), match shortlist in the match dialog, match view and Call 2 pack. Real calls on made-up data worked.

Decisions by the user: first slice "Safety and flow"; Jotform replaced at once; applicant emails from the shared IBKT address signed with the volunteer's name; Approve Super Admin only; "references are back" = References Submitted is Yes; real Claude calls allowed for testing.

**Why:** Mia's brief asks that she gives final approval, ID files are never seen by volunteers or Ask Queenie, and that Oriel sends the applicant emails.

**How to apply:** Added 2026-12-06: decline, adopted elsewhere and fostering email templates, the tightened UAE Form 2 (same link, version from the country, applied by the UAE handler), and Word transcripts (docx, no package). Still open: PDF transcripts (needs a library, asked the user), per-cat fee, replies on the record. Still open: Call 1 booking (Mia chooses Google Business Standard or a Calendly team plan, then set `IBKT_BOOKING_URL`; `.env.example` was not updated because the edit was blocked), pulling transcripts from Google Meet, replies landing on the record (Mailgun inbound), Mia's own standard questions in `server/aiReview/standardQuestions.md`, Mia approving all draft wording (Form 1 and 2, referee form, emails), a real end-to-end run on a throwaway application (Form 1, links, Form 2, referee emails, video upload), the home video (250 MB, on disk and deleted after, a real upload to Monday not yet run because it would notify Mia, run it on a throwaway application), joint advert and bonded-pair shortlist, Mia to turn off the Jotform workflows and point the website to `/forms/apply`. See [[cat-form-b-2026-12-05]] for the advert and Claude wiring this reuses.
