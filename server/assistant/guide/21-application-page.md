# The application page, its tabs and adoption stages

## Who can open an application

Admins and Super Admins can open every application. A Volunteer can open an application only when that Volunteer is its Case Owner. Anyone else sees a message that the application is not assigned to them.

## The header and its buttons

The header shows the applicant name and the current stage. These buttons can appear at the top right.

- "Preview" shows the Pre-Adoption Form answers that were saved with the application, read-only, on one scrolling page. The button is disabled, with an explanation on hover, when no answers were saved. That happens for applications created before Add Application existed or outside Oriel.
- "Email applicant" appears while the stage is New Application or Active Application. See the section "Emailing the applicant" below.
- "Match and Call 2 pack" appears when a cat is matched. It shows the adopter, the cat and the call notes side by side, and the pack for Call 2: the cat's profile, the fee, the nearest airports and travel, and the open points from Call 1. "Copy the pack as text" copies it. The fee is set when the contract is issued, so the pack says when it is not set yet.
- "Withdrawn" appears while the stage is New Application or Active Application. It asks why the adopter pulled out, archives the application and sets the cat back to Adoption Ready. The reason stays on the application and shows under the header.
- The stage buttons move the application to the next stage. See the section "Adoption stages".

## Adoption stages

An application has one stage at a time. The stages are New Application, Active Application, Approved Application, Rejected Application, Archived Application and Completed Application.

### Buttons in the header

- In New Application, the buttons are "Mark Active" and "Reject". They are disabled until a Case Owner is assigned on the "Overview" tab. Hover over a disabled button to see the reason.
- In Active Application, the buttons are "Approve" and "Reject". "Reject" is disabled until a cat is linked on the "Matching" page.
- "Approve" is for a Super Admin only (Mia). It is disabled, with the reasons on hover, until all of these are true: exactly one cat or one whole bonded group is matched, References Submitted is Yes on the "References" tab, the home video is approved on the "Screening" tab, and Call 2 is done when it is marked as required. The server enforces the same rules. An Admin or a Case Owner prepares the application, and Mia approves it from the "Ready for Mia" tab.
- Each button asks for confirmation. Click "Confirm" to continue or "Cancel" to stop.
- No buttons appear in the other stages.

### What a stage change does to the cats

- "Approve" sets the linked cats to Adopted.
- "Reject" unlinks the cats and sets them back to Adoption Ready. Archiving an application before it is approved does the same.
- Archiving an Approved or Completed application keeps its cats as Adopted.
- An Approved application cannot go back to New Application or Active Application.

### Stage changes that happen automatically

Oriel moves some applications on its own when a form arrives.

- When the Adoption Form arrives (either the UK and other countries version or the UAE version), an application in New Application moves to Active Application.
- When a volunteer issues the final adoption contract through the contract form, an application in New Application or Active Application moves to Approved Application. Oriel also links the cat by microchip number when no cat is linked yet.
- Oriel never moves an application backwards by itself. It never changes an application that is already Approved, Rejected, Archived or Completed, except for the contract move described above.
- Declines and applicants who choose fostering are handled by staff with "Reject" or by archiving the application. An applicant who pulls out is handled with "Withdrawn", which keeps the reason.

Admins can change the stage to any other value from the adoption page (see the guide section about adoptions).

## Emailing the applicant

Click "Email applicant" to send an email from Oriel. It comes from the shared IBKT address with your first name on it, for example "Sarah at IBKT", and ends "Sarah, for the IBKT team". The wording is a draft until Mia approves it. The window offers these emails.

- "Book Call 1" sends the booking link. It works only when the booking link has been set up on the server.
- "Request the home video" sends a personal link where the applicant uploads up to 3 videos, each up to 250 MB. The videos go straight onto the application's Screening tab. The link closes when the applicant presses Send, and otherwise works for 2 weeks.
- "Send the second form" sends Form 2, a personal link to a short form that asks only what is new: ID, proof of address, the vet, insurance, home and care questions and three references. For an applicant in the United Arab Emirates the same link shows the UAE version, which also has the adoption agreement and its signature, and the Emirates ID front and back. When the applicant sends Form 2, Oriel emails each of the three referees automatically.
- Every email opens a preview before it is sent. "Book Call 1", "Request the home video" and "Send the second form" also take an optional personal note, which the preview shows in place.
- "Ask for more information" and "Send an update" open a box where you write the message. Leave a blank line between paragraphs. The greeting and the sign-off are added.
- "Decline the application", "Adopted elsewhere or no longer adopting" and "Suggest fostering" send a ready-made email with an optional personal note. They send the email only and do not change the stage: use "Reject" or "Withdrawn" to close the application. The fostering email links to the foster application.

Under "Updates at each milestone" the same window sends short emails to the adopter, each with an optional personal note: "adoption approved", "fee received", "flight date confirmed" (with the flight details from the Travel tab), "on the way" and "landed". A chip says "Suggested now" when the application or the Travel record has reached that milestone, and "Sent" with the date when the email was already sent. The updates are never sent automatically.

Below the emails, "References" lists each referee with the state of their request (Sent, Opened, Answered) and a "Send request" or "Send again" button, and "Links sent" lists the video and second form links. Oriel reminds the applicant or a referee every 3 days, up to 3 times. After the third reminder the Case Owner and Mia get a notification. The notification also arrives when a video, the second form or a reference comes in. You can send 30 emails an hour.

Replies to these emails go to the IBKT info mailbox. They are not added to the application yet.

## Tabs of the application page

The page has eleven tabs: "Overview", "Communications", "Tasks", "Screening", "Debrief", "References", "Travel", "Contracts", "Payments", "Post Adoption" and "Activity".

### Overview

The "Overview" tab shows these cards.

- "Applicant Information": name, email, phone, country and city.
- "Case Information": created date, adoption stage, priority, Case Owner, Assigned Volunteer, case health, and the linked cat or cats. The linked cat shows "Not matched yet" until a cat is linked.
- "Application Details": why adopt, adoption motivation, previous cat experience, household, existing pets and work schedule.
- "ID documents": the applicant's ID files. Only Admins and Super Admins can see them. Everyone else, and the AI review, never gets them.
- "Form 2 answers": what the applicant answered in the second form. It shows once they have sent it. The ID files are not in this card.
- "Brief for Mia": shown while the stage is Active Application. "Write the brief" asks the AI for a short brief of who the applicant is, the cat, what went well, the open concerns and whether to approve. It changes nothing on the application. The newest brief shows on the cards of the "Ready for Mia" tab. Write it again after anything changes.
- "AI Review": see the section "AI review" below.

The Case Owner can be changed only by the roles that the Super Admin allows in the app settings. By default that is the Admin role. The "Assigned Volunteer" can be changed by anyone who can open the application, and only an active Volunteer can be chosen. Click the pencil icon next to a value to change it.

### Communications

The "Communications" tab is a thread of internal notes about the application. Write in the box "Write internal note... Type @ to mention someone." and click "Send". Typing @ lets you pick a colleague to mention. Web links in a note become clickable. These notes are internal and are not sent to the applicant.

### Tasks

The "Tasks" tab lists the tasks linked to this application. Click "Add Task" to create one that is linked to the application automatically. Admins also get a "My tasks" switch. See the guide section about tasks.

### Screening

The "Screening" tab follows the steps of screening in order. See the section "Screening" below.

### References

The "References" tab has three cards.

- "References": the fields "References submitted" (Yes or No), "Outcome" (Positive, Mixed or Negative) and "Notes". The team fills these in. The button "Review references with AI" asks the AI to summarise what each referee said and flag anything that does not match the application, the calls or the other referees. It drafts the notes only. The outcome is set by a person. It needs at least one reference. Check and accept the draft like any AI review.
- "Referees": three cards, "Referee 1", "Referee 2" and "Referee 3". Each shows a name, a phone number and an email. Click the pencil icon, enter "Name", "Phone" and "Email", and click "Save". Phone numbers and emails are links you can click to call or write. The names normally come from the Adoption Form, and you can type them yourself.
- "Reference checks": one card for each referee who has answered the Reference Check form, with all their answers and a signature link or the signed name. The card shows a red "Knows of criminal history" label and an alert when the referee answered Yes to the question about criminal history. Oriel does not notify anyone about this, so check the card. Before any referee has answered, the card says that no referee has answered yet.

When a referee answers through the link Oriel emailed, "References submitted" is set to Yes once every referee that was emailed has answered. A reference that arrives from the old Jotform form sets it to Yes at the first answer.

### Travel

The "Travel" tab holds the travel plan for the cat. See the section "Travel" below. It also shows a read-only "Flight" card: the flight the adoption is on, where the adopter, the Rescue Partner and the foster stand on the proposed date, the adopter's collection choice and what is still missing. Flights are planned on the "Flights" page by an Admin.

### Contracts

The "Contracts" tab has three cards. The first is "Adoption contract", where the contract is made and sent.

- "Adoption contract" makes the Pet Adoption Agreement from the application and the matched cat or cats, once the application is approved. Choose the law (England and Wales or Scotland, suggested from the address), type the adoption fee in pounds (one fee, also for two cats) and click "Preview" to check the PDF. "Make and send the draft" emails the adopter a draft marked DRAFT to read, and it cannot be signed. The draft names each cat with its Oriel ID and leaves the microchip number empty. It also attaches the cat's vet reports from Oriel. The final contract has the microchip number and attaches the cat's passport pages. Before you send, the confirmation says which documents are attached and warns when a cat has none. The email never mentions a missing document. After the draft was sent, "Make and send the final contract" emails the final contract signed for IBKT in your name, with a button that opens it online. The adopter types their full name and agrees, and Oriel keeps the signed PDF and emails them a copy. The card shows four steps: draft sent, final contract sent, signed by the adopter and fee paid. When the final contract is sent, Oriel sets Payment Required to GBP and Payment Status to Pending if they are empty. When the fee arrives, set the status to Paid on the Payments tab. If the fee is still Pending 3 days after the contract is signed (for a cat that flies, 3 days after the flight is marked Completed), the Case Owner and the Super Admins get a notification, then another every 7 days, at most 3. The adopter is not emailed about the fee. If the card says the bank details are not set on the server, ask the administrator to add them. The fee is saved on the application.
- "Contract status" shows three items with a Yes or No: "Draft Contract Generated", "Final Contract Sent" and "Signed Contract Received".
- "Contract files" lists the uploaded contract files. Click "Upload files" to add files and choose a type for each: "Draft contract", "Final contract (sent)", "Signed contract" or "Other".

Uploading a file of the first three types sets the matching status to Yes. The contracts that Oriel makes are stored here too. Deleting a file does not change a status. When files of more than one type exist, chips such as "All" let you filter the list.

### Payments

The "Payments" tab has "Payment status" and "Payment date". The status can be Pending, Paid, Not Sent or Refunded. Payments are marked manually in Oriel. When you choose Paid and no date is set, Oriel fills in today's date. Oriel never clears the date by itself. To clear it, edit "Payment date" and leave it empty.

### Post Adoption

The "Post Adoption" tab is described in the guide section about adoptions and post-adoption follow-up.

### Activity

The "Activity" tab lists the history of changes made to the application, with who made each change and when.

## Screening

The "Screening" tab shows the steps in this order: Call 1, Home video, Call 2, and then any extra calls. Admins and the Case Owner can use this tab.

### Call 1

Call 1 has the fields "Date", "Completed" (Yes or No), "Sentiment" (Positive, Neutral or Concern) and "Summary". Below them is the "Transcript" area.

### Home video

The "Home video" step has "Video submitted" (Yes or No), "Video approved" (Yes, No or Needs Clarification) and "Review notes". Click "Upload video" to add the video file. The list of video files shows who uploaded each file and when. Each file can be deleted after a confirmation.

### Call 2

Call 2 has the fields "Date" and "Summary", and the same "Transcript" area as Call 1. It also has the field "Call 2 required". The rest of the Call 2 step is greyed out until "Call 2 required" is set to Yes. The field "Call 2 required" itself can always be changed.

### Extra calls

Click "Add call" at the bottom of the tab to add another call. The first one is Call 3, the next is Call 4, and so on, up to 20 extra calls. An extra call has a "Date", a "Summary" and a transcript area, like Call 2. Click "Delete call" on an extra call to remove it. The confirmation says that this deletes the date, the summary and every transcript of that call, and that it cannot be undone. Earlier debrief versions are kept.

### Transcripts

Each call has a "Transcript" area with these buttons.

- "Upload file" adds a transcript file. Allowed types are text, subtitle (VTT and SRT), Word and PDF files.
- "Paste text" opens a window where you paste the transcript text.

The debrief is made from the transcripts, on the "Debrief" tab. Click a pasted transcript to open its full text in a window. That window has "Copy text" and "Close". Each transcript can be deleted after a confirmation. Before any transcript exists, the area says "No transcript yet. Upload the file from the call tool, or paste the text."

## AI review

Oriel can ask an AI (Claude) to help with an application. The AI only makes a draft. A person decides whether to keep it. Before the AI reads anything, Oriel takes out the applicant's name, email addresses and phone numbers. ID documents are never sent. The AI never gives a score, a risk level, a recommendation, a suggested next action or a view on whether to approve. It checks only against IBKT's written documents: the Gold Standard v1.0, the adoption requirements v1.0 (cited as R1 to R11), the adoption contract and the cat's own record.

### Reviewing the form

On the "Overview" tab, click "Review form with AI" in the "AI Review" card. The AI reads the application answers and suggests a summary, missing information and suggested questions for the call. It gives no verdict.

### Flags for Mia

The "Flags" card on the "Overview" tab lists what the applicant has stated that conflicts with an IBKT requirement, for example garden access for the cat (R3) or a refusal to have pet insurance (R2). A flag is not a refusal. Mia decides. Mia and the Super Admins are notified when a flag appears.

### The Debrief tab

The "Debrief" tab holds one debrief for the applicant, in the IBKT template. Everyone who can sign in as staff or volunteer can read it, including section 5. Rescue Partners and fosters cannot. Only Admins and the Case Owner can make or update it.

- "Applicant overview" is filled in by Oriel from the record.
- Click "Make debrief with AI" (or "Update debrief with AI") to draft sections 1 to 4: the call debrief, non-alignment with IBKT requirements (each with its rule reference), outstanding information and follow-up, and agreed next steps. At least one call transcript is needed. An update also lists what changed, what was clarified and what is still open.
- A window shows the draft. "Accept draft" saves it as the next version. "Discard draft" changes nothing. Every accepted version is kept and can be opened from the "Version" list.
- Section 5, "IBKT internal assessment", is written only by people: observations, concerns, cat-specific suitability, decision on progression, and rationale and conditions. The reviewer and the date are set automatically when it is saved. A new AI version never changes it.
- The "Debriefs" page in the menu lists every applicant with a debrief, so that a volunteer can read a case that is not theirs.

If the AI finds nothing that conflicts, the debrief says so and adds that this does not establish that the requirements are met. Missing information is never a flag. Food is guidance and is never flagged.

### Checking the draft

- After a review runs, a message appears: "New AI draft", with the kind of review and the date. Click "Review draft".
- Click "Accept draft" to save it. The change is logged in the "Activity" tab. Values cannot be accepted one by one.
- Click "Discard draft" to throw the draft away. Nothing changes.
- Click "Close" to leave the draft waiting for later.

### The AI Review card

The "AI Review" card on the "Overview" tab shows the accepted "Summary", "Missing information" and "Suggested questions". The line at the bottom says which review the values came from and who accepted it. The link "AI history" opens the earlier runs.

Treat the AI result as a help. Check it against the application before acting on it. If a "Mock AI" label appears, the text is sample text and not a real review (the server is not connected to Claude). There is a daily limit on reviews. If the AI is not set up, a message says so, and transcripts can still be added.

## Travel

The "Travel" tab holds the travel plan for the cat. See the section "Travel" below. It also shows a read-only "Flight" card: the flight the adoption is on, where the adopter, the Rescue Partner and the foster stand on the proposed date, the adopter's collection choice and what is still missing. Flights are planned on the "Flights" page by an Admin.

### Contracts

The "Contracts" tab has three cards. The first is "Adoption contract", where the contract is made and sent.

- "Adoption contract" makes the Pet Adoption Agreement from the application and the matched cat or cats, once the application is approved. Choose the law (England and Wales or Scotland, suggested from the address), type the adoption fee in pounds (one fee, also for two cats) and click "Preview" to check the PDF. "Make and send the draft" emails the adopter a draft marked DRAFT to read, and it cannot be signed. The draft names each cat with its Oriel ID and leaves the microchip number empty. It also attaches the cat's vet reports from Oriel. The final contract has the microchip number and attaches the cat's passport pages. Before you send, the confirmation says which documents are attached and warns when a cat has none. The email never mentions a missing document. After the draft was sent, "Make and send the final contract" emails the final contract signed for IBKT in your name, with a button that opens it online. The adopter types their full name and agrees, and Oriel keeps the signed PDF and emails them a copy. The card shows four steps: draft sent, final contract sent, signed by the adopter and fee paid. When the final contract is sent, Oriel sets Payment Required to GBP and Payment Status to Pending if they are empty. When the fee arrives, set the status to Paid on the Payments tab. If the fee is still Pending 3 days after the contract is signed (for a cat that flies, 3 days after the flight is marked Completed), the Case Owner and the Super Admins get a notification, then another every 7 days, at most 3. The adopter is not emailed about the fee. If the card says the bank details are not set on the server, ask the administrator to add them. The fee is saved on the application.
- "Contract status" shows three items with a Yes or No: "Draft Contract Generated", "Final Contract Sent" and "Signed Contract Received".
- "Contract files" lists the uploaded contract files. Click "Upload files" to add files and choose a type for each: "Draft contract", "Final contract (sent)", "Signed contract" or "Other".

Uploading a file of the first three types sets the matching status to Yes. The contracts that Oriel makes are stored here too. Deleting a file does not change a status. When files of more than one type exist, chips such as "All" let you filter the list.

### Payments

The "Payments" tab has "Payment status" and "Payment date". The status can be Pending, Paid, Not Sent or Refunded. Payments are marked manually in Oriel. When you choose Paid and no date is set, Oriel fills in today's date. Oriel never clears the date by itself. To clear it, edit "Payment date" and leave it empty.

### Post Adoption

The "Post Adoption" tab is described in the guide section about adoptions and post-adoption follow-up.

### Activity

The "Activity" tab lists the history of changes made to the application, with who made each change and when.

## Screening

The "Screening" tab shows the steps in this order: Call 1, Home video, Call 2, and then any extra calls. Admins and the Case Owner can use this tab.

### Call 1

Call 1 has the fields "Date", "Completed" (Yes or No), "Sentiment" (Positive, Neutral or Concern) and "Summary". Below them is the "Transcript" area.

### Home video

The "Home video" step has "Video submitted" (Yes or No), "Video approved" (Yes, No or Needs Clarification) and "Review notes". Click "Upload video" to add the video file. The list of video files shows who uploaded each file and when. Each file can be deleted after a confirmation.

### Call 2

Call 2 has the fields "Date" and "Summary", and the same "Transcript" area as Call 1. It also has the field "Call 2 required". The rest of the Call 2 step is greyed out until "Call 2 required" is set to Yes. The field "Call 2 required" itself can always be changed.

### Extra calls

Click "Add call" at the bottom of the tab to add another call. The first one is Call 3, the next is Call 4, and so on, up to 20 extra calls. An extra call has a "Date", a "Summary" and a transcript area, like Call 2. Click "Delete call" on an extra call to remove it. The confirmation says that this deletes the date, the summary and every transcript of that call, and that it cannot be undone. Earlier debrief versions are kept.

### Transcripts

Each call has a "Transcript" area with these buttons.

- "Upload file" adds a transcript file. Allowed types are text, subtitle (VTT and SRT), Word and PDF files.
- "Paste text" opens a window where you paste the transcript text.

The debrief is made from the transcripts, on the "Debrief" tab. Click a pasted transcript to open its full text in a window. That window has "Copy text" and "Close". Each transcript can be deleted after a confirmation. Before any transcript exists, the area says "No transcript yet. Upload the file from the call tool, or paste the text."

## AI review

Oriel can ask an AI (Claude) to review an application. The AI only makes a draft. A person decides whether to keep it. Before the AI reads anything, Oriel takes out the applicant's name, email addresses and phone numbers. ID documents are never sent. The AI compares the form and the call notes with IBKT's standard questions, flags anything that does not match, lists what is still unanswered and suggests follow-up questions. The standard questions are kept in a list that Mia can change.

### Reviewing the form

On the "Overview" tab, click "Review form with AI" in the "AI Review" card. The AI reads the application answers and suggests a summary, concerns, missing information, suggested questions, a recommendation and a risk score.

### Reviewing a call

On the "Screening" tab, click "Review call with AI" in a call. The button works only when the call has a transcript. The AI reads pasted text and uploaded text and Word files (txt, md, vtt, srt, csv, docx). It cannot read other files, such as a PDF, and the review says which files it did not read. The AI reads the transcript and suggests a call summary, the other review texts, a recommendation, a risk score and a suggested next action. For Call 1 it also suggests the sentiment and whether Call 2 is required.

### Checking the draft

- After a review runs, a message appears: "New AI draft", with the kind of review and the date. Click "Review draft".
- A window shows a table with three columns: "Field", "Current value" and "AI suggests".
- Click "Accept draft" to save every suggested value into the application. The change is logged in the "Activity" tab. Values cannot be accepted one by one.
- Click "Discard draft" to throw the draft away. Nothing changes.
- Click "Close" to leave the draft waiting for later.

### The AI Review card

The "AI Review" card on the "Overview" tab shows the accepted values: "Recommendation" (Needs Review, Proceed or High Risk), "Risk score" out of 100, "Summary", "Review", "Concerns", "Missing information", "Suggested next action" and "Suggested questions". A higher risk score means a riskier application. The line at the bottom says which review the values came from and who accepted it. The link "AI history" opens the earlier runs with what the AI suggested and what it was given.

Treat the AI result as a help. Check it against the application before acting on it. If a "Mock AI" label appears on the card, the text is sample text and not a real review (the server is not connected to Claude). There is a daily limit on reviews. If the AI is not set up, a message says so, and transcripts can still be added.

## Travel

The "Travel" tab is available to Admins and the Case Owner. An application has at most one travel record.

- Before a record exists, the tab shows "Start travel" with an optional "Travel date (optional)". Starting creates the record with the status Planning, linked to the application and its cat.
- The record has these fields: "Status" (Awaiting Information, Planning, Ready, In Transit, Completed or Cancelled), the cat, "Travel date", "Arrival date", "Flight number", "Crate size" (Small, Medium, Large or XL), "Crate weight" with a kg or lb choice, "Departure airport", "Arrival airport" and "Travel notes".
- Each field is saved when you change it.
- The crate weight must be above zero. A weight without a unit is saved in kg. The arrival date cannot be before the travel date.
- Changes are written to the activity log. Nobody is notified about travel changes.

Below the travel record, once the adoption is approved, the Travel tab has a "Going home" card for each cat. It shows the rescuer's checklist with how many reminders were sent and whether Mia was told it is late, with "Remind the Rescue Partner now" when something is missing. It also shows the going-home list and where it is: with the foster, filled in by the foster, confirmed by the Rescue Partner, or sent to the adopter. Staff can read and edit the list. When the Rescue Partner has confirmed it, "Check done: send the list to the adopter" emails it to the adopter as a shopping list, with an optional personal note, and the list is then locked.

The Travel tab on the cat page shows the same travel record of the application the cat is matched to. An edit on either page appears on the other. A travel record can only be started from the application page.
