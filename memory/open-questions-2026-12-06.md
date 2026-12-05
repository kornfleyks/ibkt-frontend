---
name: open-questions-2026-12-06
description: Questions still open for the user and for Mia on 2026-12-06 (application flow, advert, cats); check this list before asking again or assuming an answer
metadata:
  type: project
---

Open questions, kept so they are asked once and not forgotten. Remove a line when it is answered.

**For the user (decisions I am waiting for)**
- PDF transcripts: add a PDF text library (a new dependency), or keep PDFs as "save as Word or paste the text"? Word (.docx) is already read.
- Adoption fee: add a fee to the cat or to the match so the Call 2 pack can show it (changes the cat record)? Today the pack shows the application's Adoption Fee, which exists only after a contract is issued.
- Replies to applicant emails landing on the record: build the Mailgun inbound route (needs a setting in the Mailgun account)?
- Call 1 booking: the user asked whether the individual Calendly link works as `IBKT_BOOKING_URL`. Answered: it works but is one person's calendar and a 60 minute event. Not yet decided whether to use it for now (the "Book Call 1" email says about 30 minutes and would need changing to 60). The user must add the setting on Render and in the local `.env` (I cannot read or edit `.env`, and my edit of `.env.example` was blocked by the permission system).
- Commit and push of the last documentation changes (roles guide, server README, three older docs) was offered and not answered.
- The extra security review of the last commit (936234a, the Word reader and UAE form 2) was offered and not answered.
- Earlier, still open: the open findings of the first security review (Admin bypass `POST /api/admin/rescuers` and `/resend-link`, medium, and low items), the Cat ID reset before real cats move in (delete test cats, restart `cat_code_seq`, needs approval), deleting the test Wix requests ("bill kifo", "test 1", Mia's tests, duplicate Sara Capesciotti, needs approval), and whether the listing check should require every Form B medical and personality field and whether "Ask Queenie" on the advert is Mia only.

**For Mia (through the user)**
- Choose the booking tool for Call 1: Calendly team plan or Google Business Standard (the second also allows Google Meet transcripts to be fetched automatically).
- Approve all draft wording: Form 1, Form 2 (UK and UAE), the referee form, the applicant and referee emails (including decline, adopted elsewhere and fostering), the privacy notice, the cat form emails and the check-in emails.
- Give her own standard questions for Ask Queenie (`server/aiReview/standardQuestions.md` holds a placeholder list of ten).
- Turn off the Jotform workflows and point the website to `/forms/apply`.
- Ask about Omar Temsah reminders (from the 2 Dec list).

**Not tested yet (needs a go-ahead and a throwaway record)**
- A real end to end run: Form 1, the links, Form 2, the referee emails and a home video upload to Monday. The video upload would also notify Mia.
- A real Volunteer test account (the role tests used a fake sign-in).
- The screens were never opened in a browser.

**Why:** the user asked on 2026-12-06 to keep outstanding questions in memory. See [[application-flow-2026-12-05]] and [[cat-form-b-2026-12-05]] for what was built.

**How to apply:** at the start of a session about this project, read this list and ask only what is still open. Do not repeat a question the user has answered, and do not nag about the booking tool: the user asked me to stop repeating it.
