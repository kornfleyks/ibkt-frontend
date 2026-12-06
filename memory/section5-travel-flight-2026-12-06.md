---
name: section5-travel-flight-2026-12-06
description: Section 5 of Mia's 30 Nov brief (Travel and flight day): the plan, decisions and progress of the Flight record work started 2026-12-06
metadata:
  type: project
---

Section 5 rows: 5.1 Flight record (consolidated or ad hoc), 5.2 proposed date with one-tap yes or no, 5.3 export for each agent, 5.4 adopter collection form, 5.5 rescuer countdown with chasers and Mia's overview, 5.6 settling-in guide email, 5.7 flight day messages. Doc to write: `docs/flights.md`.

Decisions by the user (2026-12-06): build all seven rows in one pass; export is a generic CSV until the agents send their templates; a "no" to the date takes the cat off the flight into a "waiting for a later flight" list and tells Mia and the Case Owner; the proposed-date email is sent when staff press Send, not automatically.

Design: new app-only tables `flights`, `flight_cats` (one row for each cat, flight_id null while waiting), `flight_confirmations` (cat and party: adopter, rescuer, foster), `travel_collection` (one for each application), `travel_prep` (one for each cat: vet check, crate delivered, ministry check, who brings the cat). New link purposes `flightdate`, `collection`, `dropoff` in `applicant_links`. Code in `server/flights/`, emails in `server/mail/flightEmails.js`. A flight's fields are copied to the Travel record of each cat's application, so the Travel tab stays the single record per application, and the flight status moves the Travel status (booked: Ready, departed: In Transit, landed: Completed). The rescuer countdown is a card on the existing going-home page of the rescuer.

Progress: see the end of this file.

**Why:** Mia's brief wants one place to plan a flight for several cats, ask everyone to confirm the date, hand the agent a sheet, and keep the rescuer and adopter informed up to landing.

**How to apply:** read `docs/flights.md` once it exists. See [[section4-going-home-2026-12-06]] and [[open-questions-2026-12-06]].

## Progress
- Built and tested 2026-12-06 (not committed): server (`server/flights/`, `server/mail/flightEmails.js`, schema run on the live database), routes, 6-hourly reminders, screens (Flights page, flight page, three public pages, rescuer countdown card, Travel tab Flight card), docs/flights.md, Postman Flights folder. Tests: 92 rules, 108 service, 44 routes, 14 Travel copy, all passing. Screens not opened in a browser.
- Old notes, now done: written and passing 92 pure checks (rules, email wording, CSV): `src/constants/flights.js`, `server/flights/` (rules, store, people, travelSync, export, view, service), `server/mail/flightEmails.js`, schema in `scripts/databaseSchema.js` (NOT yet run on the live database), link purposes in `applicantLinks/store.js`, collection fields in `travel/fields.js`.
- (Done) routes (staff, public, rescuer portal), reminders job, register in `index.js`, run the schema, database checks, then the screens (Flights page and detail, public pages flight-date, collection, drop-off, rescuer countdown card, Travel tab card), service JS, docs/flights.md, assistant guide, postman, open questions.
