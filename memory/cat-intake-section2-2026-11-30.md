---
name: cat-intake-section2-2026-11-30
description: Section 2 of Mia's brief (cat intake and listing), first part built and uncommitted 2026-11-30: Cat ID C-0127, date into foster, readiness additions, partner view, Mia notification; Form B and drafts still open
metadata:
  type: project
---

Built 2026-11-30, not committed, browser not tested. The user chose: small items first, plus Form B later; new fields also created as Monday columns; Cat ID format `C-0127`.

**Done**
- Monday columns on the Cats board created with `server/scripts/createCatCodeColumns.js`: "Cat Code" (text, `CAT_CODE`) and "Date into Foster" (date, `DATE_INTO_FOSTER`). The database got them through `databaseSchema.js --refresh`. The long Monday item id column titled "Cat ID" is a different thing and is untouched.
- Cat ID: `server/catCodes.js` takes the next number from the sequence `cat_code_seq`, `createCatFromInput` sets it for every new cat, and `POST /api/cats/:id` refuses to change it. Shown next to the name on the cat page, cat cards and the partner's My Cats. The Cats list search finds it. The 13 existing cats are all test cats and were NOT numbered (`scripts/backfillCatCodes.js` is a dry run unless `--apply`), so the first real cat is C-0001. The sequence was reset to 1 after a test that used two numbers.
- Listing check (`src/constants/catReadiness.js`): added date of birth and at least 3 months in foster. The cat form asks for both dates, the cat page has "Date into foster" (Rescue Information card), date of birth is in the Passport section. Cats already Adoption Ready, Reserved or Adopted stay exempt.
- Partner view: each Intake cat in My Cats lists what is still needed before listing.
- Photos: the portal cap is 10 (listing needs 6).
- Super Admins get a bell notification "Cat From Partner" when a partner adds a cat. No notification list yet.
- Docs, Queenie guide (`11-cat-page.md`, `32-rescue-partners.md`) and `docs/adoption-ready-gate.md` updated.

**Not done (section 2 of the brief)**
- Form B with draft saving and required fields: needs Mia's "forms for the developer" document (the exact questions). Ten fields do not exist yet: rescue story, routine, food, litter, bite history, fears, best quality, ideal home, mouth and teeth check, and a date-of-birth-estimated tick.
- The "New from partners" list for Mia, the Gender list bug (a menu that stays open when the page scrolls: could not be reproduced without a browser, a guess would be risky), a "Listed before Oriel" flag, personality and behaviour edit controls on the cat page (2.2), foster handover (2.1a), advert changes (2.3), check-ins (2.4), real cats move-in (2.5).
- The Monday outbox has 22 pending rows after the test (two test cats were created and deleted); the server flushes them when it runs.

**Why:** Mia's brief of 30 Nov is the reference ([[rescue-partner-flow-2026-11-30]]).
**How to apply:** ask for the forms document before Form B. Keep the Cat ID out of web addresses. When the real cats move in, number them in the order they are added (call the backfill with --apply only after the test cats are deleted).
