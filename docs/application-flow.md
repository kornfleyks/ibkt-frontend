# Application Flow

Status: built 2026-12-05 for section 3 of Mia's 30 Nov 2026 brief (first slice: safety and flow). The server rules were tested over HTTP against the live database without writing to any application. The screens have not been tried in a browser, and the code is not deployed yet.

## What this slice does

- An application can be withdrawn, with a reason.
- Approve is limited to a Super Admin and needs a matched cat and the references back.
- A "Ready for Mia" list shows the applications that can be approved.
- A pipeline board shows every application by step, with its owner.
- The applicant's ID documents can be seen by Admins only.

Not in this slice: the IBKT-branded Form 1 and Form 2, referee emails, applicant emails, the Call 1 booking, the video upload link, and the Ask Queenie connections (call review, matching shortlist, reference summaries). They follow in the next slices.

## Withdrawn

- The Withdrawn button is on the header of a New or Active application (`WithdrawApplicationButton.jsx`). It asks for a reason of at most 1000 characters.
- `POST /api/applications/:id/withdraw` (`server/applicationFlow.js`) is for Admins and the application's Case Owner. It sets the stage to Archived Application, which already frees the linked cat and sets it back to Adoption Ready (`applyStageEffects` in `server/applications.js`). It then keeps the reason in the table `application_withdrawals`, one row for each application, and writes an Activity Log entry that quotes the reason.
- An approved application cannot be withdrawn. An approved adoption is cancelled with Reject, which also frees the cat.
- No Monday column was added. A withdrawn application is an archived application that has a row in `application_withdrawals`, so nothing changes on the Monday board. The Applications page has a "Withdrawn" tab built that way, and an archived application with a reason shows "Withdrawn by ... Reason: ..." under its header.
- `GET /api/applications/withdrawals` answers the reasons of all withdrawn applications, for the tab and the notice.

## Approve

The server refuses an Approve (`approvalRefusal` in `server/applications.js`, called by `POST /api/applications/:id`) unless all of these are true:

- the user is a Super Admin (Mia's level), answer 403 otherwise;
- the application is Active, answer 409 otherwise;
- a cat is linked and References Submitted is Yes on the References tab, answer 409 with the reasons otherwise.

The screens show the same reasons on the disabled Approve button (`src/config/applicationStageActions.js`) and the confirmation names the cat that will be marked Adopted. The rules are in `src/constants/applicationPipeline.js` (`approvalProblems`), shared by the server and the screens. Other stage changes are not affected.

## Ready for Mia and the pipeline

- "Ready for Mia" is a tab of the Applications page. It lists the Active applications that pass the Approve checks (`isReadyForMia`).
- The List and Pipeline switch at the top of the page shows a board, one column for each step: New, Call 1, Home video, Matching, Call 2, References, Ready for Mia, Approved. Each card shows the applicant, the cat, the Case Owner and the Assigned Volunteer. The choice is kept in the address (`?view=pipeline`).
- The column is worked out from the record (`pipelineStageOf`), never stored. An Active application is Ready for Mia when it passes the Approve checks, otherwise it sits at the first step not done: Call 1 not completed, home video not approved, no cat, Call 2 required without a summary, or references not back. Rejected and archived applications are not on the board.
- Ask Queenie's summary on the Ready for Mia list comes with the Ask Queenie slice.

## ID documents

The ID files of an applicant (column ID Documents, filled by the adoption form) are for Admins and the Super Admin only.

- `GET /api/applications/:id/id-documents` answers 403 to everyone but an Admin or Super Admin. It returns short-lived Monday links, shown in the "ID documents" card of the Overview tab (`IdDocumentsCard.jsx`). Other roles see a line that says the documents are visible to Admins only.
- No other route returns them. The column is not one of the application's fields, the database copy is read only by the Admin table viewer, and the Monday proxy now refuses a request that names the column and blanks it in every answer (`server/mondayProxyGuard.js`).
- Ask Queenie never gets them: the AI reviews read text fields only (`server/aiReview/applicationFields.js`). Do not add the file column to that list.

## Form 1 (the application)

`/forms/apply` (`src/constants/forms/applicationForm1.js`) is a tightened, IBKT-branded version of the Pre-Adoption Form, from Mia's forms document. It never asks for ID, proof of address, references or an emergency contact. Questions that Jotform's form also has keep their question number, so the same handler applies a submission (`server/jotform/handlers/preAdoption.js`). New questions (landline, work phone, where in the UK, open to other cats, landlord allows cats, past cats, and the privacy tick with the AI and transcription wording) are kept with the application's answers, shown on Preview under "More from the application form", and written as lines into the household, pets and cat-interest columns that Call 1 and Ask Queenie read. A new application made on this form gets a confirmation email ("We have your adoption application"). The wording is a draft until Mia approves it.

## Emails to applicants and referees

`server/mail/applicantEmails.js` has the templates: received, booking, video request, second form, more information, update, referee request and reminders. They come from the shared IBKT address with the volunteer's name ("Sarah at IBKT") and end "Sarah, for the IBKT team". A volunteer sends them from the application page with "Email applicant" (`EmailApplicantButton.jsx`), which also shows the links already sent and whether they were opened or answered. A volunteer may send 30 a hour. Replies go to `MAIL_REPLY_TO` (info mailbox): they do not land on the record yet, that needs Mailgun inbound routes and is not built.

## Links, the video and the second form

Emailed links are rows of `applicant_links` (`server/applicantLinks/store.js`): only a hash of each code is kept, a newer link of the same purpose replaces the older one, a link answers once, and a bad, used or expired code answers the same 404. The pages need no sign-in:

- `/home-video/:code` uploads the home video straight onto the application's Video column (at most 250 MB, mp4, mov, m4v or webm, checked by content) and sets Video Submitted to Yes. The video is written to a temporary file on the server's disk as it arrives (`server/applicantFlow/videoUpload.js`), sent to Monday from that file without loading it into memory, and the file is deleted as soon as the request ends, whether Monday took it or not. A file left by a crash is removed at start-up and before the next upload. A dead or used link is refused before the video is received, and at most 2 videos are received at a time. The server accepts a request for up to 15 minutes (`requestTimeout` in `index.js`, the Node default is 5) so a slow phone connection can finish a large video. Monday holds the only copy.
- `/apply/details/:code` is Form 2 for UK and other non-UAE applicants (`applicationForm2.js`): name and email shown from the record, one box for what changed, ID and proof of address (to the Admin-only ID Documents column), chief owner and employer, emergency contact, vet and insurance, costs, home and care answers, declaw (must be No), consent to home checks, and three references (at most one relative, distinct emails). It fills the referee columns and the Form 2 answers card, then emails each referee.
- UAE applicants get the existing UAE Adoption Form and Agreement from the same "Send the second form" button.
- `/reference/:code` is one referee's reference (Mia's changes: one plain question on financial means, a tick instead of a signature, "Can we call you?" kept). Answers go to the References tab. References Submitted becomes Yes when every referee that was emailed has answered. The application's Case Owner and Mia get a notification of type Application Update for each video, second form and reference.

## Chasing

`server/applicantFlow/chase.js` reminds the applicant or referee every 3 days, up to 3 times, with a fresh link each time (the old one stops working). After the third reminder the Case Owner and Mia are told once. It runs every 6 hours with the other background jobs.

## Ask Queenie

- References review: "Review references with AI" on the References tab. It summarises what each referee said, flags mismatches with the application, the calls and the other referees, and drafts the Reference notes and outcome for a person to accept.
- Brief for Mia: the "Brief for Mia" card on the Overview tab of an active application writes a short brief (who, the cat, what went well, open concerns, whether to approve). It is kept as a run and changes nothing on the application. The newest brief shows on the cards of the Ready for Mia tab.
- Shortlist: "Ask Queenie for a shortlist" in the match dialog suggests up to 3 free, Adoption Ready cats with a reason and the point to check. It only suggests: a person selects the cat and confirms the match. Any staff member who can match may use it, 20 times an hour.
- Match and Call 2 pack: the button on an application with a cat matched shows the adopter, the cat (with its live advert) and the call notes side by side, and the pack for Call 2: the fee, the nearest airports and travel, and the open points from Call 1. It copies as text. The fee is the application's Adoption Fee, which is only set when the contract is issued, so the pack says when it is not set yet.
- All of these go through the AI provider setting (`AI_PROVIDER=claude`) with names, emails and phone numbers taken out, and never receive ID documents, referee names or contact details.

## Jotform

Form 1, Form 2 and the reference page replace Jotform's forms. The Forms page lists the old copies as replaced and the "Send Adoption Form" button is gone from the application page, because "Email applicant" sends the second form. Jotform's webhooks and import handlers still work, so a submission that arrives from Jotform is still applied. To finish the move, Mia turns off the Jotform workflows and points the website links to `/forms/apply`.

## Setup

Run `node scripts/databaseSchema.js` once on each database. It creates `application_withdrawals` and `applicant_links` and widens the AI run kinds (done on the live database on 2026-12-05). Redeploy the server for the new routes. New settings: `IBKT_BOOKING_URL` (the Call 1 booking page, the "Book Call 1" email is refused until it is set), and `AI_PROVIDER=claude` for the Ask Queenie features. `APP_BASE_URL` must be set, because every emailed link is built from it.

## Not built

- The Call 1 booking itself (Google Business Standard or a Calendly team plan is Mia's choice) and pulling transcripts from Google Meet.
- Replies to applicant emails landing on the record.
- A joint choice when a bonded pair is matched: the shortlist lists bonded cats separately.
- Form 2 for the UAE: the existing UAE form is used as it is.
