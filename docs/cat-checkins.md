# Cat Check-ins (Form C)

Status: built 2026-12-05 from the forms document (21 Nov 2026) and the brief of 2 Dec 2026 (item 2.4). The server parts were tested against the live database with a throwaway cat. The screens have not been tried in a browser, and moving a check-in's photos and videos from the pending column to the cat was not run.

## Flow

1. Every 6 hours `server/checkIns/schedule.js` looks at every Adoption Ready cat. A cat under 7 months (from the date of birth) is due every 14 days, an older cat, or one with no date of birth, every 30 days. The first check-in falls due that long after the cat's update clock started (a cat that was listed before this existed gets a clock when the schedule first sees it).
2. The Rescue Partner of the cat is emailed a link (`server/mail/checkInEmails.js`). The link opens `/cat-update/:code` with no sign-in and can be forwarded to the foster. It works for 21 days.
3. The six questions are in `src/constants/catCheckIn.js`. Photos, videos and vet reports can be added, up to 15 for one check-in (the cap is checked in the database update, and an upload that loses a race is taken back out). They wait in the cat's pending files column and do not touch its own columns. Dismissing a check-in removes its files from that column, and the schedule removes the files of a check-in nobody answered once its link has expired.
4. The answers are saved as "answered" (table `cat_form_checkins`). Mia gets a bell at once, marked "Urgent" when the cat is no longer with the partner or there is health news. An answer that only says there is nothing to report ("None", "No", "N/A", "Nothing new" and similar, `hasNews` in `src/constants/catCheckIn.js`) is not health news, and the questions about health, behaviour and anything else do not keep it.
5. A reminder carries a new code and the older code stops working, so a check-in has one working link. A check-in nobody answers is reminded after 3 and 6 days. After 9 days the Super Admins get a bell. A check-in the partner asked for with "Send an update" is not reminded.
6. "Updates to review" (`/updates`, Admins can read, only a Super Admin decides) lists the answers. Accept writes the news onto the cat (one dated line in Special Notes), moves the new files to the cat's Photos, Videos and Medical Documents, restarts the 3-month update clock and asks Queenie for a new version of the live advert when there is news about health, behaviour or how the cat is (`redraftForUpdate`, docs/cat-adverts.md). The live advert stays live and shows "Needs review" until Mia approves the new version. Dismiss leaves the cat as it is. A cat that is no longer with the partner is not changed: Mia sets its status herself.

## Send an update

On every cat that is no longer Intake, the partner has "Send an update". It makes a check-in at once (at most 10 a day for one cat) and opens the same form.

## Replaces the 3-monthly reminder

`server/index.js` no longer starts `catUpdates/check.js` (brief 2.4: replace today's 3-monthly staff reminder). The clock rows, the flag and the "Update received" button on the cat page stay, and accepting a check-in records an update received.

## Not built

The wording of the emails is a draft for Mia.

## Bonded pairs and groups

A bonded group of 2 or 3 cats has one check-in (brief 2.7), kept under the cat with the lowest id, like its advert. The schedule asks only that cat, and the interval is the shortest of the group (14 days when any cat is under 7 months). The email, the form and Mia's card name the group ("Luca and Leo"), and the form says "are" instead of "is". When Mia accepts the update:
- the news is added to the Special Notes of every cat of the group, with "for Luca and Leo" in the line;
- every cat's update clock restarts;
- new photos, videos and documents go to the lead cat;
- the joint advert is redrafted once.

## Needs review

Accepting an update that changes what the advert mentions (health, behaviour or how the cat is) marks the live advert "needs review" at once, whether or not Queenie could write a new version. The mark is on the live row (`review_requested_at` and `review_reason` of `cat_advert_drafts`) and goes away when Mia approves the next version. The mark that compares the cat's details with the advert's hash still exists as well.
