---
name: section4-going-home-2026-12-06
description: Section 4 of Mia's 30 Nov brief (confirmed adoption to travel): checklist, crate training, going-home list, milestone emails and the adoption contract (4.1) built 2026-12-06
metadata:
  type: project
---

Section 4 rows: 4.1 contracts, 4.2 rescuer checklist due 2 weeks before the flight, 4.3 going-home list, 4.4 crate training, 4.5 adopter milestone updates. Doc: `docs/going-home.md`.

Built 2026-12-06 (uncommitted at the time of writing): 4.2, 4.3, 4.4 and 4.5. `server/goingHome/` (store, checklist rules, context, routes, reminders job), table `going_home`, `cat_id` and purpose `goinghome` on `applicant_links`, rescuer page `/rescuer/cats/:id/going-home`, foster page `/going-home/:code`, Going home card on the Travel tab, milestone templates in the Email applicant dialog (approved, paid, flight, departed, arrived; suggested from the record, never automatic). 53 server checks passed with fake ids; the routes that need a real Rescue Partner login and a real send were not run (the only approved adoption in the data has a real partner). Screens never opened in a browser.

Decisions by the user (2026-12-06): contract wording copied from the Jotform contract forms through its read-only API, with Mia checking it; the adopter signs in Oriel (typed signature, PDF copy by email, like the Rescue Partner Agreement); the fee is typed when the contract is generated and kept on the application's Adoption Fee; build checklist, list and emails first, contracts after.

**Why:** Mia's brief wants the rescuer to hand over passport, vaccinations, microchip and records two weeks before the flight, and the adopter to get a going-home shopping list and updates in IBKT's voice.

Contracts (4.1) were built the same day, see `docs/contracts.md`: the draft to read, then the final contract signed online with a typed name, one fee typed when it is made, England and Wales or Scotland, 1 or 2 cats. The bank details are server settings (`CONTRACT_BANK_*`), never in the repository. The schema script must run once for the `adoption_contracts` table. The database layer, routes, emails and screens were not run against a real application.

**How to apply (written before the contracts were built, now done):** 4.1 was: generate the draft and final contract PDFs (England and Wales, Scotland) from the record, sent the same day, signed in Oriel. The PDF writer in `server/mail/signedAgreementPdf.js` is one page and Latin-1 only, so a multi-page writer is needed. Contract terms are in the Jotform forms 203072984903054 (England and Wales) and 220265883187362 (Scotland), 1 or 2 cats; `server/scripts/exportJotformFormStructure.js` downloads a form's structure. Form E (the adopter's collection choice) from the forms document is not in these rows and not built. See [[application-flow-2026-12-05]] and [[open-questions-2026-12-06]].
