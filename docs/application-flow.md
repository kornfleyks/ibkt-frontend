# Application Flow

Status: built 2026-12-05 for section 3 of Mia's 30 Nov 2026 brief (first slice: safety and flow). The server rules were tested over HTTP against the live database without writing to any application. The screens have not been tried in a browser, and the code is not deployed yet.

## What this slice does

- An application can be withdrawn, with a reason.
- Approve is limited to a Super Admin. It needs exactly one cat or one whole bonded group matched, the references back, the home video approved, and Call 2 done when it is required (`approvalProblems` in `src/constants/applicationPipeline.js`, `matchProblems` in `server/applications.js`).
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

`server/mail/applicantEmails.js` has the templates: received, booking, video request, second form, more information, update, decline, adopted elsewhere, fostering, referee request and reminders. Decline, adopted elsewhere and fostering are the three emails Jotform's approval workflow sent when an application ended. They send the email only, with an optional personal note: Reject or Withdrawn closes the application, and the fostering email links to the foster application. They come from the shared IBKT address with the volunteer's name ("Sarah at IBKT") and end "Sarah, for the IBKT team". A volunteer sends them from the application page with "Email applicant" (`EmailApplicantButton.jsx`), which also shows the links already sent and whether they were opened or answered. A volunteer may send 30 a hour. Replies go to `MAIL_REPLY_TO` (info mailbox): they do not land on the record yet, that needs Mailgun inbound routes and is not built.

## Links, the video and the second form

Emailed links are rows of `applicant_links` (`server/applicantLinks/store.js`): only a hash of each code is kept, a newer link of the same purpose replaces the older one, a link answers once, and a bad, used or expired code answers the same 404. The pages need no sign-in:

- `/home-video/:code` uploads the home videos straight onto the application's Video column: up to 3 videos on one link, each at most 250 MB, mp4, mov, m4v or webm, checked by content (client decision of 9 Dec 2026). Each video is its own upload, and `applicant_links.files_received` counts them. Send (`POST /api/public/home-video/:code/done`) closes the link, sets Video Submitted to Yes and gives the team one notification. The video is written to a temporary file on the server's disk as it arrives (`server/applicantFlow/videoUpload.js`), sent to Monday from that file without loading it into memory, and the file is deleted as soon as the request ends, whether Monday took it or not. A file left by a crash is removed at start-up and before the next upload. A dead or used link is refused before the video is received, and at most 2 videos are received at a time. The server accepts a request for up to 15 minutes (`requestTimeout` in `index.js`, the Node default is 5) so a slow phone connection can finish a large video. Monday holds the only copy.
- `/apply/details/:code` is Form 2 for UK and other non-UAE applicants (`applicationForm2.js`): name and email shown from the record, one box for what changed, ID and proof of address (to the Admin-only ID Documents column), chief owner and employer, emergency contact, vet and insurance, costs, home and care answers, declaw (must be No), consent to home checks, and three references (at most one relative, distinct emails). It fills the referee columns and the Form 2 answers card, then emails each referee.
- UAE applicants get the UAE version of Form 2 from the same personal link (`uaeForm2.js`, chosen from the application's country, never from the request). It is the UAE Adoption Form and Agreement tightened: it keeps the Emirates ID front and back, the new questions, the three references with their emails and the adoption agreement with its signature, and drops what Form 1 already asked plus what Mia's document removes (the time of night to call, the cat food brand, rescue information). The wording of the questions that remain and the agreement text are the old form's own. The answers are put into the UAE form's Jotform shape, with the name and email from the application, and applied by the UAE handler (`server/applicantFlow/uaeForm2.js`), so the Emirates ID goes to the Admin-only ID Documents column and the signature still sets Signed Contract Received. There is no separate proof of address for the UAE: the Emirates ID carries the address.
- `/reference/:code` is one referee's reference (Mia's changes: one plain question on financial means, a tick instead of a signature, "Can we call you?" kept). Answers go to the References tab. References Submitted becomes Yes when every referee that was emailed has answered. The application's Case Owner and Mia get a notification of type Application Update for each video, second form and reference.

## Chasing

`server/applicantFlow/chase.js` reminds the applicant, a referee, an adopter who has not signed the final contract (docs/contracts.md) or a foster who has not filled in the going-home list (docs/going-home.md) every 3 days, up to 3 times, with a fresh link each time (the old one stops working). After the third reminder the Case Owner and Mia are told once. For a foster the Rescue Partner who invited them is also emailed, because they can follow up. A contract that is signed or was replaced, and a list that the foster finished or the Rescue Partner confirmed, are never chased: the link is closed when the job finds it. It runs every 6 hours with the other background jobs.

## Ask Queenie

- References review: "Review references with AI" on the References tab. It summarises what each referee said, flags mismatches with the application, the calls and the other referees, and drafts the Reference notes and outcome for a person to accept.
- Brief for Mia: the "Brief for Mia" card on the Overview tab of an active application writes a short brief (who, the cat, what went well, open concerns, whether to approve). It is kept as a run and changes nothing on the application. The newest brief shows on the cards of the Ready for Mia tab.
- Match options (client decision of 9 Dec 2026): the match dialog keeps a list of options for the application, each a cat or a whole bonded group, in the app-only table `application_match_options` (`server/matchOptions/`). An option does not reserve its cats, so a cat can be an option for several applications. "Choose this one" checks the cats again, links them as Linked Cat with the Match Confidence, sets them to Reserved and releases the other options. Linked Cat keeps meaning the chosen match, so every other screen reads it as before. The open options are also released when the application is approved, rejected or withdrawn.
- Shortlist: "Ask Queenie for a shortlist" in the match dialog suggests up to 3 free, Adoption Ready cats with a reason and the point to check. A bonded pair or group is one entry of the shortlist, judged for all its cats together, and it is a candidate only when every cat of it is Adoption Ready and free (`candidatesFrom` in `server/aiReview/matching.js`). It only suggests: a person selects the cat and confirms the match. Admins and the application's Case Owner may use it (the same people who see the application on the Matching page), 20 times an hour.
- Match and Call 2 pack: the button on an application with a cat matched shows the adopter, the cat (with its live advert) and the call notes side by side, and the pack for Call 2: the fee, the nearest airports and travel, and the open points from Call 1. It copies as text. The fee is the application's Adoption Fee, which is only set when the contract is issued, so the pack says when it is not set yet.
- All of these go through the AI provider setting (`AI_PROVIDER=claude`) with names, emails and phone numbers taken out, and never receive ID documents, referee names or contact details.

## Jotform

Form 1, Form 2 and the reference page replace Jotform's forms. The Forms page lists the old copies as replaced and the "Send Adoption Form" button is gone from the application page, because "Email applicant" sends the second form. Jotform's webhooks and import handlers still work, so a submission that arrives from Jotform is still applied. To finish the move, Mia turns off the Jotform workflows and points the website links to `/forms/apply`.

## Setup

Run `node scripts/databaseSchema.js` once on each database. It creates `application_withdrawals` and `applicant_links` and widens the AI run kinds (done on the live database on 2026-12-05). Redeploy the server for the new routes. New settings: `IBKT_BOOKING_URL` (the Call 1 booking page, the "Book Call 1" email is refused until it is set), and `AI_PROVIDER=claude` for the Ask Queenie features. `APP_BASE_URL` must be set, because every emailed link is built from it.

## After the approval

The adoption contract (a draft to read, then a final contract the adopter signs online) is in docs/contracts.md. The going-home side of an adopted cat is in docs/going-home.md: the rescuer checklist with its reminders, crate training and the going-home list. The adopter milestone emails (adoption approved, fee received, flight date confirmed, on the way, landed) are templates of the "Email applicant" dialog with an optional personal note, suggested from the application and the Travel record and never sent automatically.

## Security review of 6194247

Two reviewers read the commit on 2026-12-05 and the findings were fixed the same day:

- The shortlist route needs access to the application, and the withdrawals list shows a Volunteer only the applications they are the Case Owner of (an Admin sees all).
- The referee's identity answers (name, phone, email, signature) are never sent to Claude, because the redaction does not find a short phone number typed without a prefix.
- Text typed by people has its angle brackets written as entities before it goes between the tags of a Claude request, and the system prompt says a sentence that asks for a score or outcome is not evidence.
- An address gets at most 6 emails a day from IBKT through these templates. A name written into a referee email keeps only letters, spaces, hyphens, apostrophes and full stops at the end of a word. A referee cannot use the applicant's own email address. Two referees with the same address are refused.
- The 15-minute request timeout is only for the home video route. A request with a body to any other route is ended after 5 minutes (a GET is not timed, so the live event stream is not cut).
- The pages have `no-referrer`, and the briefs request is sent only by Admins.

Known limits that were reviewed and kept: an applicant can name a friend as a referee who answers for them, because Oriel cannot tell, so Mia's team still reads the references. Any signed-in staff member can still read every application through the existing list routes.

## Not built

- The Call 1 booking itself (Google Business Standard or a Calendly team plan is Mia's choice) and pulling transcripts from Google Meet.
- Replies to applicant emails landing on the record.
- Reading PDF transcripts. A Word transcript (.docx) is read, and its text is redacted like any other (`server/aiReview/docxText.js`, no package added). A PDF is not read: taking its text out needs a library, and a PDF is never sent to Claude as a file because a file cannot be redacted. The review says which files it did not read.
