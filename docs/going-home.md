# Going Home

Status: built 2026-12-06 for section 4 of Mia's 30 Nov 2026 brief (rows 4.2 to 4.5). The rules, the database layer, the emails and the routes were tested with fake ids, and the routes that need a real Rescue Partner login were not run. The screens have not been tried in a browser. Row 4.1, the contracts, is in docs/contracts.md.

## What it does

When Mia approves an adoption, each cat of it gets a going-home record. It holds:

- the **rescuer checklist**, due 2 weeks before the flight (4.2), with reminders and a flag to Mia;
- **crate training** (4.4), as an item of the checklist with a note;
- the **going-home list** (4.3, Form D of the forms document), filled in by the foster, checked by the rescuer, checked by IBKT and sent to the adopter as a shopping list;
- the **milestone emails** to the adopter (4.5), sent from "Email applicant" with a personal note.

## The checklist

Defined in `server/goingHome/checklist.js` from the cat's record, never typed:

| Item | Done when |
|---|---|
| Final passport | Passport marked complete and at least one passport page uploaded |
| Vaccinations | First Tricat, Booster Tricat and Rabies vaccination dates are all set |
| Microchip | A real microchip number and the implant date are set |
| Medical records | At least one vet report is uploaded |
| Going-home list | The Rescue Partner confirmed it (or it was sent) |
| Crate training started | The Rescue Partner pressed "Crate training has started" |

The due date is the flight date of the application's Travel record minus 14 days (`CHECKLIST_DUE_DAYS_BEFORE_FLIGHT`). Without a flight date there is no deadline and no reminder, only the first notice. The microchip number is used to decide the item and is never shown to the Rescue Partner or put in an email.

## Reminders

`server/goingHome/reminders.js` runs every 6 hours for every cat whose application is approved and whose flight is not completed or cancelled. The timing is not in the brief, so it follows the other chasers (`planReminders` in `checklist.js`, compared by whole days):

- The Rescue Partner gets the checklist by email once, when the adoption is confirmed.
- Reminders go out 7 days before the due date, 3 days before and on the due date, when something is missing, at most one a day.
- After the due date Mia and the Case Owner get a notification once (type Application Update), and the Rescue Partner is reminded every 3 days, up to 3 more times.

Each step is claimed in the database first (`going_home`), so a restart or two servers never send twice. Staff can also press "Remind the Rescue Partner now" (once an hour for each cat).

## The going-home list

`src/constants/goingHome.js` has the nine questions of Form D in the forms document's words. Food, litter and where the cat sleeps are required.

1. The Rescue Partner opens the cat's going-home page, enters the foster's name and email and sends the link (`/going-home/:code`). The link is a row of `applicant_links` (purpose `goinghome`, one for each cat, only its hash stored, 14 days). A new link replaces the old one.
2. The foster fills the list in without an account. They can open the link again and send new answers until the Rescue Partner confirms. The Rescue Partner gets an email when the foster is done.
3. The Rescue Partner reads and corrects the answers, saves and confirms. The Case Owner and Mia get a notification.
4. Staff check and edit the list on the Travel tab (Going home card). When it is confirmed, "send the list to the adopter" emails it as a shopping list with an optional personal note, and locks it. The send is claimed once, and given back if the email fails.

Status: `not_started`, `with_foster`, `foster_done`, `rescuer_confirmed`, `sent`.

A foster who has not answered is chased by `server/applicantFlow/chase.js`, like an applicant: a reminder with a new link every 3 days (the old link stops working), up to 3 times. Then the Rescue Partner is emailed that the foster did not answer, so they can contact the foster or fill the list in themselves, and the Case Owner and Mia are told once. Nothing is chased once the foster has finished, the Rescue Partner has confirmed the list, or the flight is over.

## The milestone emails

Templates in `server/mail/applicantEmails.js`: approved, paid, flight, departed, arrived. They are in the "Email applicant" dialog under "Updates at each milestone". A chip says "Suggested now" when the application or Travel record has reached that point (`suggestedMilestones`), and "Sent" with a date when it was. They are never sent automatically. The flight update takes the date, airports and flight number from the Travel tab. All the wording is a draft until Mia approves it.

## Who sees what

- The Rescue Partner sees only their own cats, and only after the adoption is approved (before it, the page says the adoption is not confirmed yet).
- The foster page shows only the cat's name and the questions. It never shows the adopter or the Rescue Partner's details.
- Staff access follows the application page: Admins and the Case Owner.

## Files

- Server: `server/goingHome/` (`store.js`, `checklist.js`, `context.js`, `routes.js`, `reminders.js`), `server/mail/goingHomeEmails.js`, the milestone and list templates in `server/mail/applicantEmails.js`, the table `going_home` and the `cat_id` of `applicant_links` in `server/scripts/databaseSchema.js` (run once, done on the live database on 2026-12-06).
- Screens: `src/pages/RescuerGoingHome`, `src/pages/ApplicantLinks/GoingHomePage.jsx`, `src/components/ActiveApplications/Workspace/Travel/GoingHomeCard.jsx`, `src/components/GoingHome/ListEditor.jsx`, the Going home button on the cat card of `src/pages/RescuerCats`.

## Not built

- Form E, the adopter's collection choice, which the forms document sends with the flight details.
