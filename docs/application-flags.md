# Flags for Mia and the form rules of 10 December 2026

Mia answered the questions about the screening documents on 10 December 2026. This page describes the parts of those answers that are about the forms, the application page and the home assessment. The AI debrief is described separately when it is built.

## Flags

A flag is an answer on Form 1 or Form 2 that departs from a documented IBKT requirement. A flag only repeats what the applicant answered. A person decides what it means.

| Flag | Raised when |
|---|---|
| Outdoor access | Form 1 says anything other than indoors only. A catio counts as indoors. Garden access and supervised time outside are flagged. |
| Pet insurance not accepted | Form 2 says the applicant will not have pet insurance. |

Food is guidance only and is never flagged.

- The rules are in `server/applicationFlags/rules.js`. They are worked out from the saved answers each time, so nothing is stored and a flag follows the answers. Answers saved before 10 December keep the earlier wording and are read correctly.
- The Super Admins are notified once, when Form 1 creates the application and when Form 2 arrives (`server/applicationFlags/notify.js`).
- The Overview tab shows a "Flagged for Mia" card with `GET /api/applications/:id/flags`. It is for Admins and the application's Case Owner, like the rest of the application page.

## Form changes

- Form 1: the outdoor choices are indoors only, indoors with a catio, access to a garden or other outdoor space, and indoors with supervised time outside. A required "I am 18 or over" tick was added.
- Form 2: the answer "I would rather cover vet bills myself" and its follow-up question were removed. Insurance is now Yes or No. A renter (from the first form's answer) must also upload written landlord permission. The file is kept with the ID documents, which only Admins can open. The UAE version is unchanged.

## Home assessment

The home video is the standard home assessment. On the home video step, staff can record that a visit was done in person, with a date and a note (`server/homeVisit/`, table `application_home_visits`).

## Database changes

Run `server/scripts/databaseSchema.js` once on each database. It adds the column `travel_prep.not_sedated_at` and the table `application_home_visits`.
