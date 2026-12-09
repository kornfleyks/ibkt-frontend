# Daily List for Rescue Partners

Status: built 2026-12-09 from the decision of Mia on 8 Dec 2026. The rules, the email wording, the once-a-day claim and the run were tested with fake data and a fake mail sender. The sources of tasks and news were also read against the live database for every partner, without sending anything. No real email was sent. The screens were built and pass lint and the build, but have not been opened in a browser.

## What it does

Rescue Partners are busy and do not sign in only to check. Each partner now receives one email a day, written as a short task list, and only on a day when there is something in it. It is sent at 9am UAE time, which is 05:00 UTC.

The subject is "Your IBKT list for today: 3 things to do" (with the right number). On a day with news and no tasks the subject is "News about your cats from IBKT".

## The tasks

Every open task of the partner's cats appears with the cat's name, one line on what is needed, the deadline and a button that opens the task in Oriel.

| Task | Appears when | Deadline |
|---|---|---|
| Finish the form | The cat is Intake and the cat form still misses answers or files | 9 days after the cat was added |
| Ask the foster again | The link sent to a foster ran out before it was used | None |
| Going home checklist | The adoption is confirmed and the checklist has open items | The due date of the checklist (2 weeks before the flight) |
| Flight countdown | The cat is on a flight that has not left and a required countdown step is open | 2 days before the flight |

The order is Overdue, then Due soon (a deadline in 2 days or less), then To do. Inside a group the earliest deadline comes first and tasks without a deadline come last. A task past its deadline stays on the list as Overdue.

The same list is shown on the My Cats page, in the box "Tasks you owe", which used to say that there was nothing to do.

## The news

News needs no action. It is what happened since the last list was sent (or in the last 24 hours for the first list):

- the advert of a cat was approved;
- an update of the partner was received (Mia accepted the check-in);
- a new adoption application was made for a cat;
- a cat was adopted.

Only the names of the cats are used. No private detail of an adopter or a foster is in the email.

## How it runs

- `server/partnerDigest/run.js` runs every hour. From 05:00 UTC it sends the list to each partner who has not had one that day, so a server that was down at 9am catches up on the same day.
- A partner and a day are claimed in the table `partner_digest` before the email is sent, so a restart or a second server never sends it twice. A failed send is tried again by the next hour, at most 3 times a day.
- `server/partnerDigest/sources.js` reads the tasks and the news, `rules.js` holds the sorting, the deadlines and the subject, and `server/mail/partnerDigestEmail.js` builds the email with the IBKT look and signature (`blocks` in `server/mail/ibktEmail.js`).

## What it replaces

The separate reminders to the partner about a cat form (after 3 and 6 days, and the foster link that ran out) are no longer sent (`server/catForm/chase.js`). The reminder to the foster after 1 and 2 days stays, and so does the bell for Mia after 9 days, which is the "overdue" of a form task.

Mia is also told when the other tasks pass their deadline, by the existing notices: the going home checklist after its due date (`server/goingHome/reminders.js`) and the flight countdown less than 2 days before the flight (`server/flights/reminders.js`). Those two jobs still send their own reminders to the partner. The 2-weekly check-in email stays separate, as Mia decided.

## Testing

- **Rules and email (20 checks):** the overdue, due soon and to do states, the order, the subject, the headings, the deadlines, the buttons, the signature, and a cat name that tries to add markup.
- **Run (11 checks):** nothing before 05:00 UTC, one email for a partner with a task, tasks of the partner's own cats only, a partner with no login or only an Archived cat is skipped, a second run the same day sends nothing, a day with nothing in it sends nothing, a news-only day sends the email, a failed send is not recorded and is tried at most 3 times, and the next day starts again.
- **Real data, read only:** the tasks of all 5 partners with cats were read from the live database (form tasks with the 9 day deadline, and a going home checklist).

Not tested: a real email through Mailgun, the news from the Activity Log for an adopted cat on real data, and the box on My Cats in a browser.

## Not built

- A setting for the send time. It is fixed at 9am UAE time.
- An unsubscribe choice for a partner. The brief does not ask for one.
- Check-ins that wait for an answer are not in the list, because that email stays separate.
