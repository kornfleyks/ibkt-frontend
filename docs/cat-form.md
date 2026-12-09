# Cat Form (Form B)

Status: built 2026-12-05, from the client's forms document (21 Nov 2026) and the brief of 2 Dec 2026. The partner's cat form, the foster's link to the same form, removing a file, typed breed and colour, groups of 3, the chasing emails and the check-ins (docs/cat-checkins.md) are built. None of the screens has been tried in a browser.

## What it is

One form for each cat, in the Rescue Partner login, that combines the Kitty Profile and the Cat Passport. The questions are in `src/constants/catProfile.js` (`PROFILE_SECTIONS`). The same file holds the rules that the app and the server share (`profileValueError`).

## Flow

1. "Add a cat" asks only for the name (`src/pages/RescuerAddCat`). The server creates the cat (Intake, linked to the partner, with its Cat ID) through the existing `POST /api/rescuer-portal/cats`, or `cat-group` for bonded cats.
2. The form opens at `/rescuer/cats/:id/form` (`src/pages/RescuerCatForm`).
3. "Save draft" calls `POST /api/rescuer-portal/cats/:id`. The answers are written onto the cat's record, not into a separate draft. The cat does not change status.
4. "Submit" calls `POST /api/rescuer-portal/cats/:id/submit` with the typed name. It sets "Form Confirmed By" and "Form Submitted" and gives the Super Admins a bell (type "Cat From Partner").
5. The partner can change the form and add files until the status is no longer Intake. After that both routes answer 409.

## Server

- `server/rescuerPortal/catProfile.js`: `profileChanges` checks the answers with the shared rules and returns only what differs from the cat now. An empty answer clears the field. It works out the age from a new date of birth, and the older Friendly answers (`childFriendly`, `catFriendly`, `dogFriendly`) from the quick answers about children, other cats and dogs (Friendly gives Yes, Tolerates gives Sometimes, Cautious, Fearful, Submissive and Aggressive give No, "Don't know" gives Unknown). `profileValues` gives the cat's answers back for the form.
- A breed or colour that is not on the list is kept in the Special Notes ("Breed: ...") and the dropdown is cleared, as for the old Add Cat form. Brief item 2.1 asks to keep what the partner types, which is not built yet.
- Only the fields in `PROFILE_FIELDS` and the name can be changed. Any other key is refused with 400.
- A document is added with a type chosen first (Passport pages, Vet report or Other document): `DocumentPicker`, on the partner's form, the foster's form and the staff Documents tab. Passport pages go to the Passport File column.
- The vet reports go to the Medical Documents column and the passport pages to the Passport File column (the new upload kind `passportFile`, up to 5 files). Per-document types are not built yet.

## Data

The form needed 43 new columns on the Cats board. `scripts/createCatProfileColumns.js` made them from `NEW_PROFILE_COLUMNS` (run without `--apply` it only lists them) and wrote their ids to `src/constants/boards/catProfileColumns.js`. They are text, long text, date and checkbox columns only. A choice is stored as its text and a multiple choice as "a, b, c", so the board has no new status or dropdown labels. `server/cats.js` adds them to `CAT_FIELDS`. After creating columns, run `node scripts/databaseSchema.js --refresh`.

## Listing check

`src/constants/catReadiness.js` now also needs the date of the mouth and teeth check, and the routine, food, litter tray habits, bite history, fears, best quality and ideal home. These are the fields marked `listing` in `catProfile.js`.

## Staff

The cat page, Overview tab, has a card "Cat form answers" (`src/components/Cats/Workspace/OverviewTab/FormAnswersCard.jsx`) that lists the answers read-only.

## Foster link (brief 2.1a)

- On each cat in My Cats (and on the form page) the partner presses "Ask the foster to fill in the profile", types the foster's first name, surname and email, and the server (`server/catForm/routes.js`) emails the foster a link and the partner a copy. The email is Mia's approved wording (`server/mail/catFormEmails.js`).
- The link opens `/cat-form/:code` (`src/pages/FosterCatForm`), with no sign-in, the IBKT logo and no mention of Oriel. The foster's name and email come from the invitation and can be corrected, and the page asks for their phone number. The foster sees the same draft the partner has, without the cat's name and microchip number, and cannot read or write those two.
- "Save" writes the answers onto the cat. The foster record is found by email in Fosters or added as "Not yet registered" (`catShareLinks/fosters.js`), and the cat is linked to it. The partner is emailed "[Foster] has filled in [cat]'s profile", at most once every 30 minutes. Only the partner presses Submit.
- The link works for 3 days, stops when a newer link is made for the cat, and stops as soon as the cat is no longer Intake. Only a hash of the code is kept (table `cat_form_invitations`). The partner sees sent, opened or saved on the cat.
- After the partner presses Submit the link only shows the form: a save or an upload is refused with 409, so the answers the partner confirmed cannot change. The foster's page says so.
- The cat is linked to a foster record only when the email the foster types is the email the partner invited. An invitation keeps that email. A different address is written as text in "Who is the cat with now?" and never attaches the cat to another foster's record.
- An invitation has one working link: the reminder emails carry a new code and the older code stops working. Making the invitation, revoking the earlier one and the cap of 20 invitations an hour are one locked transaction (`createInvitation`).
- `catForm/chase.js` reminds a foster who has not saved anything after 1 and 2 days (the reminder carries a new code, and the older code stops working). A link that ran out unused is a task in the daily list of the partner (docs/partner-daily-email.md).

## Chasing what is missing

`server/catForm/chase.js` runs every 6 hours. The forms document says missing answers are chased from the partner and the foster but gives no timing, so it follows the pattern of the check-ins: for a cat that is still Intake, the Super Admins get a bell after 9 days. A cat is chased for at most 60 days. Each step is claimed with a conditional update, so two servers never send twice. Since 2026-12-09 the partner is no longer emailed separately after 3 and 6 days. What is missing for a cat is a task in the partner's daily list, due 9 days after the cat was added (docs/partner-daily-email.md).

## Files and breed

- The partner can remove a file they added while the cat is Intake (`DELETE /api/rescuer-portal/cats/:id/files/:kind/:assetId`). Monday has no delete for one file, so the column is set to the files that remain.
- Keys such as `constructor` in a request are refused: the lookups of the form's fields and of the file kinds use own properties only.
- A breed or colour typed by a partner is kept in the dropdown (up to 60 letters, numbers, spaces and - ' ( ) /), matched to an existing entry whatever its capitals, and joins the shared list like one typed by staff. This reverses the earlier rule that partners do not add to the lists.
- The vet reports go to the Medical Documents column and the passport pages to the Passport File column, so a passport counts as uploaded. "Other" documents go with the vet reports.
- A bonded group may have 3 cats: the setting Max Bonded Cats was changed from 2 to 3 on 2026-12-05.

## Not built

The sex-based wording for a pair of cats (brief 2.7).
