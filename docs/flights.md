# Flights and Flight Day

Status: built 2026-12-06 for section 5 of Mia's 30 Nov 2026 brief. The rules, the database layer, the emails, the routes and the reminders were tested with fake records and a fake mail sender. The screens were built and pass lint and the build, but have not been opened in a browser. No real email was sent and no real flight, cat or application was changed during the tests.

## What it does

A flight groups the cats that travel together. Mia plans it on the Flights page, asks everyone to confirm the date, books it, and follows it to landing. Each row of section 5 maps to a part of this:

| Row | Where it is |
|---|---|
| 5.1 Flight record | The Flights page and the flight page. A flight is consolidated cargo (Mia sets the date) or ad hoc (the agent sets it). |
| 5.2 Proposed date with a one-tap yes or no | "Send the date" on the flight page. A no moves that cat to the waiting list. |
| 5.3 Export for each agent | "Export the agent's sheet" on the flight page. |
| 5.4 Collection choice | "How will you collect?" email and page, with only the options of the adopter's country. |
| 5.5 Rescuer countdown, chasers and Mia's overview | The "Flight countdown" card on the Rescue Partner's going-home page, the reminders job, and the cats table of the flight page. |
| 5.6 Settling-in guide | Sent to each adopter by itself when the flight is marked as booked. |
| 5.7 Flight day | The foster briefing, the hand-over tap, the flight number and tracker email, and the "on their way" and "landed" emails. |

## Decisions by the user (2026-12-06)

- All seven rows were built in one pass.
- The export is one plain CSV until the transport agents send their own spreadsheet or form. It has everything an agent usually asks for and a Missing column.
- When somebody answers no to the date, the cat leaves the flight, appears on the waiting list, and Mia and the Case Owner get a notification. Mia then puts it on another flight.
- The proposed date is emailed when staff press "Send the date". It is not sent when a cat is added.

## The flight

A flight has a kind, a name, a flight date, an arrival date, an agent, a flight number, the airports, a tracker link and notes. Its status moves in one direction:

| Status | Meaning |
|---|---|
| Planning | Cats are being added. |
| Date sent | The proposed date was emailed. |
| Booked | The agent has the flight. The settling-in guide goes to the adopters. |
| On their way | The flight left. The adopters get the on-their-way email. |
| Landed | The adopters get the landed email. |
| Cancelled | Allowed until the flight leaves. The cats go to the waiting list and the Case Owners are told. |

A flight takes changes to its details and cats until it leaves. A cat is on one flight at a time.

Only cats whose adoption is approved can be added. A cat comes with the other cats of the same application, because they travel together. Removing one removes them all.

## The Travel record stays the single record

The Travel tab and the fee follow-up (docs/contracts.md) read the application's Travel record, so a flight copies itself onto it. When a cat is added, or the flight changes, the record gets the travel date, arrival date, flight number and airports, and is made when there is none. The flight status moves the Travel status forward: booked is Ready, on their way is In Transit and landed is Completed. A Completed record is never set back. When a cat leaves a flight after a no or a cancellation, the flight fields are cleared from its record.

## The proposed date

"Send the date" emails each person who has not been asked yet:

- the adopter, once for the whole application, with the names of all its cats;
- the Rescue Partner and the foster, once for each cat.

The email links to a page with two buttons. A no asks once more before it is saved, because it moves the cat to a later flight. Each link answers once, and a link is a row of `applicant_links` with the purpose `flightdate` (the person is the `referee_slot`: 1 adopter, 2 Rescue Partner, 3 foster). Only a hash of the code is stored.

A cat is confirmed when every person who was asked said yes. A person with no email address cannot be asked, and the flight page shows "No email" for them. When the date of a flight that has been sent changes, the earlier answers are cleared and the flight goes back to Planning, so the new date has to be sent again. "Ask everyone again" sends the date to all of them once more.

A no takes the cat and the other cats of its application off the flight and onto the waiting list with the reason, clears the flight from their Travel record, and notifies the Case Owner and the Super Admins. The waiting cats appear at the top of the Flights page and in "Add cats".

### Chasing

An unanswered date is chased by `server/flights/reminders.js` every 6 hours: a reminder with a new link every 2 days, at most 3 times, and then the Case Owner and Mia are told once. The timing is not in the brief and follows the other chasers. A link whose date changed, whose cat left the flight or whose person answered is closed and never chased.

## The sheet for the agent

The export is a CSV with the byte order mark, so Excel reads accents correctly. Each row is one cat: flight, dates, flight number, airports, the cat's details (including the microchip number), the crate size and weight from the Travel record, who brings the cat, the Rescue Partner, the adopter's contact details and collection choice. The Missing column lists what is not filled in for that cat: flight date and number, airports, microchip, passport, crate size and weight, and the adopter's email, phone, address and collection choice. The same gaps are shown on the flight page before anything is exported. A cell that would be run as a formula by a spreadsheet is quoted, except phone numbers.

The export contains personal data of the adopters and the microchip numbers, so only Admins can download it. It is built to be handed to the transport agent. Do not send it anywhere else.

## How will you collect?

The adopter chooses from the options of their country (Form E of the forms document):

| Country | Options |
|---|---|
| England | Collect from the airport on the day of arrival, or a pet taxi that the adopter arranges and pays for. |
| Scotland | Collect after 2 days of quarantine, or same-day delivery by Pets on the Move, paid by the adopter. |

The country comes from the address with the same rule as the contract (`suggestedLaw`). When the address does not say, staff choose England or Scotland in the cat's details dialog. Other countries are not covered yet. The adopter can open the link again to change the choice, and staff can also type the choice for them. The choice is written to the Travel record: airport collection and pet taxi map to the existing Collection Method labels, and the others are Other with the words in Other Collection Method. The choice is kept in `travel_collection`, one row for each application.

## The rescuer countdown

For each cat on a flight the Rescue Partner sees a "Flight countdown" card on the going-home page, with the days to go and:

| Item | Done when |
|---|---|
| Passport done | The cat's passport is complete (the same rule as the going-home checklist). |
| Vet check before travel | Optional. The Rescue Partner marks it done or skipped. |
| Crate delivered | The Rescue Partner says the crate arrived. |
| Ministry check | The Rescue Partner confirms it. It opens 7 days before the flight and is due 48 hours before. Before it opens the button is disabled. Staff can set it at any time. |
| Cat is not sedated | The Rescue Partner or staff confirm that the cat has not been sedated for the flight. It is required, so a missing tick is reminded and flagged like the other required items. |
| Who brings the cat | The Rescue Partner, the foster or the agent. |

A cat under six months old cannot be put on a flight: adding it, or any cat of its application, is refused with a message (`isTooYoungToFly` in `server/flights/rules.js`, from the cat's date of birth). A cat without a date of birth is not blocked. A step can be undone. The card also has "has been handed over". The steps are kept in `travel_prep`, one row for each cat. Mia sees the same list for every cat in the cats table of the flight page and can change any step in the cat's details.

The reminders job emails the Rescue Partner when the flight is 7, 4 and 2 days away and a required item is missing, at most one a day. When the flight is less than 2 days away and something is still missing, Mia and the Case Owner are told once. The timing is not in the brief.

## Flight day

All of these are emails from IBKT with the team signature. The wording is a draft until Mia approves it.

- **Settling-in guide:** sent to each adopter when the flight is marked as booked. It explains the 3-3-3 rule: 3 days to decompress, 3 weeks to learn the routine and 3 months to feel at home.
- **Flight number and tracker:** sent by "Send the flight details" once the flight number is set. It includes the tracker link and the collection choice.
- **Foster briefing:** sent by "Send the briefing". It tells the foster what to do on the day and who brings the cat, and has a button that confirms the hand-over.
- **Hand-over:** the foster's button, the Rescue Partner's button, or staff mark it. Mia and the Case Owner are notified once.
- **On their way** and **Landed:** sent to the adopters when the flight is marked as on its way or landed. Landing sets the arrival date to today when none was set.

Each step is claimed in the database for each application before the email is sent, so two clicks send it once. If an email fails, the claim is given back and the flight page shows who was not reached. A second press sends only to those people.

The milestone emails of the Email applicant dialog (docs/going-home.md) still exist and are not sent by the flight. Use one or the other for a message, so an adopter does not get two.

## Access

- The Flights pages and every `/api/flights` route are for Admins and Super Admins.
- The Travel tab shows a read-only Flight card to the Case Owner as well, without email addresses.
- A Rescue Partner sees only the countdown of their own cats.
- The three links in the emails need no sign-in. The code in the address is the credential, a wrong or expired code gets the same answer, and the pages are rate limited like the other public forms. They show the cat names and the date, and nothing about the other people.

## Files

- Server: `server/flights/` (`rules.js`, `store.js`, `people.js`, `travelSync.js`, `export.js`, `view.js`, `service.js`, `routes.js`, `reminders.js`), `server/mail/flightEmails.js`, the five tables and three link purposes in `server/scripts/databaseSchema.js` (run on the live database on 2026-12-06), `server/applicantLinks/store.js` and the collection fields in `server/travel/fields.js`.
- Shared: `src/constants/flights.js`.
- Screens: `src/pages/Flights/` (list and flight page), `src/components/Flights/`, `src/pages/ApplicantLinks/` (`FlightDatePage.jsx`, `CollectionPage.jsx`, `DropOffPage.jsx`), `src/components/GoingHome/FlightCountdown.jsx`, `src/components/ActiveApplications/Workspace/Travel/FlightCard.jsx`, `src/services/FlightsService.js`.

## Testing

- **Rules, emails and export (92 checks):** cleaning a flight, the status moves, the proposed date states, the chasing timing, the ministry window, the countdown and its reminders, the wording of every email, and the CSV (formulas, phone numbers, commas, gaps).
- **Service and reminders (108 checks):** run on the real database with fake ids, with the cat and application records, the Travel record, the people to write to and the mail sender replaced. They cover adding cats (a pair together), the proposal emails (who gets one), answering yes and no, a changed date, booking and the guide, the details, the briefing and the hand-over, the countdown steps, departing and landing, a failing email giving its claim back, cancelling, removing a cat, the collection form, and the reminders with the clock moved forward. The test rows were deleted afterwards.
- **Copying a flight onto the Travel record (14 checks):** run on an in-memory Travel store. They cover making the record, writing only what changed, the status moving forward and never back from Completed, the collection choice, clearing the flight, and the date order rule.
- **Routes (44 checks):** who may call each route, validation, the export headers, and the same 404 for every public code that does not work.

Not tested: the screens in a browser; a real email through Mailgun; a write to a real Travel record (the copy is tested on an in-memory store, and the real Travel store was tested earlier through the Travel tab routes); the rescuer routes with a real Rescue Partner login; the whole flow with a real approved adoption.

## Not built

- The agents' own layouts. The export is one generic sheet until their templates arrive.
- Northern Ireland, Wales and other countries for the collection choice.
- A tracker that updates by itself. The tracker link is typed by staff.
- A flight overview for the Case Owner. Only Admins have the Flights page.
- Entries in the activity log for flights. The Travel record changes are logged, the flight itself is not.
