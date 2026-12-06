# Cat Adverts

Status: rebuilt 2026-12-05 from Mia's "IBKT Adoption Profile Writing Instructions" and "Template" and the brief of 2 Dec 2026 (item 2.3). The server parts were tested with real Claude calls on a made-up cat and over HTTP against the live database. The screens have not been tried in a browser. Nothing is posted to the website: that part is groundwork only (see "The website").

## What an advert is

Each cat has up to four texts, in Mia's format (`server/adverts/template.md`):

- a tagline (a short, personality-led headline);
- the front window copy, 60 to 80 words (the instructions say 60 to 90 and the website card takes 80, so 80 is the limit);
- the full profile (about 200 to 350 words): introduction, the narrative, Medical information, the cat's ideal home with Children, Other cats, Dogs, Indoor/outdoor, Food and Additional requirements, the Rescue story and the closing invitation to complete IBKT's pre-adoption form;
- internal notes that are never published (what is missing, unverified or conflicting).

The line under the headline ("Available for adoption anywhere in the UK", then age, sex, vaccination, neutering, microchip, FIV and FeLV) is not written by Claude. `factsLine` in `server/adverts/rules.js` makes it from the record, so nothing in it is assumed: what is not recorded reads "to confirm", never "no".

## Bonded pairs and groups

A bonded group of 2 or 3 cats has one joint advert and one website listing (brief item 2.7). The advert is kept under the cat with the lowest id, so every cat of the group reads and writes the same versions (`server/adverts/group.js`). Both cats' Advert tabs show it, with a note saying so, and a change made on one tab is a change for the other. Mia approves it once.

- Queenie writes it from the details of every cat, each under its own heading, and is asked to say who each cat is, how they are together and why they go together. The front window copy stays at 60 to 80 words.
- It is written only when every cat of the group passes the listing check. The Advert tab lists what is missing, with the cat's name in front of each item.
- The names of the rescuer, the foster and the other private people of every cat of the group are kept out, as for one cat.
- The "needs review" mark compares the details of the whole group, so adding a cat to the group or changing any cat marks it.
- The website listing is one row, kept under the lowest cat id, with the group's name ("Luca and Leo"), each cat's own age, facts and answers, and the photos and videos of every cat.
- The preview shows the photos of all the cats.
- An advert that was written for one cat before it was bonded stays under that cat's id. If that cat is not the lowest id of the group, the group's advert starts again.
- Setting one cat of a group to Reserved or Adopted sets the others to the same (`changeCat` in `server/cats.js`). A cat that is Archived is left as it is. Both cats of a pair answer a check-in together (docs/cat-checkins.md).

## When it is written

- Only after the cat passes the listing check (`readinessProblems`). `changeCat` in `server/cats.js` calls `maybeStartAdvert` after every change of a cat, so the first advert is written, in the background, by the change that completes the cat (a partner's save, a foster's save, a staff edit). Before that there is no draft and Approve is disabled.
- Again when Mia asks Queenie for a change ("Ask Queenie to change…"), and when she accepts an update that changes the story (`redraftForUpdate`, from `server/checkIns/routes.js`).
- Claude is given only what was answered. A field nobody answered is left out, never sent as "No" (the record shows "No" for some unanswered yes or no fields, so `catDetails` reads medication from its text). The microchip is sent only as "Microchipped: Yes". Names of the people around the cat (rescuer, foster, whoever filled in the form) that were typed into free text are replaced by "[a person]" before anything is sent (`redactNames`). The rescuer, the foster, contacts, the location and the microchip number are never sent.

## Versions, live and approval

- Every version is a row of `cat_advert_drafts`: a draft written by Claude (reasons `ready`, `retry`, `change`, `update`), an edit by hand (`edit`), a version brought back (`restore`), a failure with its error, and an approval (`approve`). Each row keeps who did it and what Mia asked.
- The newest approved row is the live advert. Approving locks nothing. Mia can write a newer version, the live one stays live until she approves it, and then the new one replaces it.
- Only a Super Admin (Mia) approves. While a live advert exists, only she can change, edit or restore. Before the first approval any staff member can edit the draft.
- Approve works on the exact draft she looked at (`draftId`): if the text changed meanwhile it answers 409. It also needs the listing check to pass, the checks to have run, and no rule of the voice broken. If the checks found something she must confirm that she read it.
- "Needs review": each row keeps a hash of the details it was written from (`detailsHashOf`). When the cat's details no longer match the live advert's hash, the live advert shows "Needs review". An advert approved before this existed has no hash and is not flagged.
- "Ask Queenie to change…" sends the current text and Mia's words to Claude, which rewrites the advert. A request to break a rule, or to say something not in the record, is refused in the internal notes.

## The checks

Each new version is checked automatically (and "Check again" runs them again):

- **Rules tested in code** (`mechanicalChecks`): an em dash or en dash, an emoji, a banned phrase (fur baby, hooman, purrfect, furever), a money figure, an email, phone number or web address, a long number like a microchip number, a [placeholder], the front window outside 60 to 80 words, the name of the rescuer or foster, and no other private name. These stop Approve. Warnings that do not stop it: a profile far from 200 to 350 words, where the cat is now, and a possible Oxford comma.
- **A Claude review** (one call, `reviewAdvert`): statements the record does not back, and anything outside IBKT's voice (puns, clichés, Oxford commas, sentimental language, a call to action that suggests meeting the cat). It sees only the public text, never the internal notes. Items it lists only to say they are fine are dropped.
- When the first draft breaks a rule that can be tested, Claude is asked once to fix exactly those problems.

## Screens

- **Advert tab** (`src/components/Cats/Workspace/AdvertTab.jsx`): the live advert (with "Needs review"), the newer version with its checks, Edit by hand, "Ask Queenie to change…", Preview, Approve (Mia only, with the reasons it is not possible yet), and the list of every version with "Use this one".
- **Preview** (`AdvertPreview.jsx`): the front window card and the full profile with the cat's photos, the first video and the compatibility answers. It is an approximation: the real layout is the website's.
- **The partner** sees the live advert of their own cat, read only and without the internal notes, on the cat's form page (`GET /api/rescuer-portal/cats/:id/advert`).

## The website

Mia: when she approves an advert, it is posted to the website through the Wix API. That part is not researched yet, so nothing is posted. The groundwork:

- Approving keeps the advert ready in `cat_website_listings` (one row for each cat, replaced by each approval, status `ready`). The payload (`buildWebsitePayload` in `server/adverts/website.js`) has the headline, the teaser (the front window copy), the full profile, the availability line, the facts line, the compatibility answers, the date of birth, the bonded cats (their ids and names) and the names and asset ids of the photos and videos. It never has the internal notes.
- `GET /api/website-listings` (Admins) lists what is ready.
- `server/website/publish.js` has `publishListing`, which throws "not set up yet". Nothing calls it. When the Wix side is known, it posts one listing and the caller sets the status to `published` or `failed`.
- Not in the payload because Oriel does not hold them yet: the page address (slug), the age band, "can go to" and "special needs". They come with the move of the real cats (brief item 2.5).

## Mia's instructions

`server/adverts/instructions.md` and `server/adverts/template.md` are Mia's two documents, word for word. They are read each time an advert is written, so a change applies to the next one without a code change. The technical rules (the answer format, no names, no money, apply instead of meeting) are in `generate.js`.

## Settings

| Setting | Meaning |
| --- | --- |
| ADVERT_DRAFTS_ENABLED | Set to true to write adverts. Off by default, so nothing is sent to Claude until it is set. |
| ADVERT_MODEL | The Claude model. Default claude-sonnet-5-5. |
| ADVERT_DRAFTS_MAX_PER_DAY | The most generations in one day (UTC), counting failures and changes but not edits, restores or approvals. Default 50. |
| ANTHROPIC_API_KEY | The API key of the Claude account. |
| ANTHROPIC_WORKSPACE_ID | The workspace of the key, sent as a header. |

On Render, set these as environment variables. Never put the key in the repository. A version costs two Claude calls: the writing and the review (a third if the first text broke a rule).
