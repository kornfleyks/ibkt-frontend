# Rescue Partner Agreement

Status: built (2026-11-25), changed to Mia's order on 2026-11-30, and changed again on 2026-12-02 (agreement page and form show the IBKT logo and no mention of Oriel, the form has no second signature, "Save draft", bells for Mia). The agreement text is version 3.0-draft (2026-12-11): the summary page and eight acknowledgements come from the client's Summary v2, and the PDF is the full agreement v3 with all tracked changes accepted. Mia's comments on v3 are still open and its blanks are not filled in, so it stays a draft. The wording of the emails is a placeholder until the client sends the final text.

## Flow

1. A visitor fills in the rescuer form on the Wix site, and the request is stored by the Wix integration (`docs/wix-integration.md`). The rescuer pack email goes out automatically.
2. The person has a call with Mia.
3. A Super Admin (Mia) opens Rescuers, then the Wix requests tab, and presses "Send agreement" on the request, or "Decline" to refuse it. Decline sends a decline email and is only possible before an agreement is sent.
4. The person receives an email with a link to the agreement page (`/rescuer-agreement/<code>`). The link works once and expires after 14 days.
5. The person ticks every point of the agreement, types their full name, and signs.
6. Signing opens the Rescue Partner form (`/become-a-rescuer/<code>`). The form has no password. The person also gets a signed copy by email, as PDFs, with a button "Continue your form" for a person who has not finished it. The form link works once and expires after 14 days. An Admin can send a new one with "Resend form link".
7. Submitting the form saves the application as Pending and tells the person that Mia will review it. No account is made.
8. Mia opens the Applications tab and approves or declines the application (Super Admin only). Approving makes the account and emails "You're approved as an IBKT Rescue Partner", with a single-use link to create the login. Declining sends the decline email.
9. The partner creates a password from the link. The request then shows as Active once they have signed in.

An existing partner who has no Wix request is invited with "Invite existing Rescue Partner" on the same tab (Super Admin only). The app makes a request for them (form name "Invited by IBKT", no pack email) and sends the agreement, then the flow continues from step 4.

The stages shown on the list are Applied, Agreement sent, Signed, Approved, Active and Declined. A request whose agreement link ran out shows "Link expired".

Oriel is not mentioned to the partner before the approval email.

## Settings

| Setting | Meaning | Default |
|---|---|---|
| `RESCUER_AGREEMENT_LINK_DAYS` | Days the link to the agreement works | 14 |
| `RESCUER_SIGNUP_LINK_DAYS` | Days the link to the form works after signing | 14 |
| `MAIL_FROM_ADDRESS` | Address emails are sent from (the name is always "Itty Bitty Kitty Tails") | postmaster of the Mailgun domain |
| `MAIL_REPLY_TO` | Where replies go | info@ittybittykittytails.com |
| `WIX_PACK_PASSWORD` | Password of the rescuer pack page, shown in the pack email | not shown when empty |
| `WIX_PACK_BOOKING_URL` | Mia's booking link, a second button in the pack email | not shown when empty |

The link settings are read from the server environment each time a link is made, so a change on Render needs only a restart. A value that is missing or not a positive number gives the default. The pack password and booking link are never stored in the repository.

The agreement text, its version, the summary shown on the page and its points are in `server/rescuerAgreement/config.js` (`AGREEMENT`). The PDF is `public/agreements/rescuer-agreement.pdf` and the IBKT Gold Standard that the page links to is `public/agreements/ibkt-gold-standard.pdf`. To make the PDF from a Word file with tracked changes, accept all changes and delete the comments first. When the wording changes, raise the version, replace the PDF, and keep the ids of points that mean the same thing.

## What is stored

The table `rescuer_agreements` has one row for each request that was sent an agreement: the email and name, the hash of each link, the expiry times, the result of the last email, and the signature. The signature is the typed name, the time, the agreement version, a SHA-256 fingerprint of the PDF, and the text of each point that was ticked. The IP address is not stored. Only hashes of the link codes are stored, so a copy of the database cannot open a link.

A declined request keeps `declined_at`, `declined_by_name` and the result of the decline email on `wix_rescuer_submissions`.

## Endpoints

Super Admin (`server/rescuerAgreement/routes.js`):

- `POST /api/wix-rescuer-submissions/:id/agreement` makes the agreement link and emails it. Sending it again makes a new link and the old one stops working. It answers 409 when the person has already signed or the request was declined.
- `POST /api/wix-rescuer-submissions/:id/decline` declines a request and emails the person. It answers 409 once an agreement was sent.
- `POST /api/admin/rescuer-invitations` with `{ firstName, lastName, email }` sends the agreement to an existing partner. It answers 409 when the email already has an account.

Admin:

- `POST /api/wix-rescuer-submissions/:id/signup-link` makes a new link to the form and emails it. It answers 409 until the agreement is signed, and after the form was submitted.
- `GET /api/wix-rescuer-submissions` lists the requests with the agreement status (none, sent, expired, signed or signedUp) and the stage.

Public (the code in the address is the only credential, and the rate limiter of `/api/public` applies):

- `GET /api/public/rescuer-agreements/:code` returns the data for the agreement page.
- `POST /api/public/rescuer-agreements/:code/sign` signs it. It needs a typed name and every point of the agreement.
- `GET /api/public/rescuer-agreements/signup/:code` returns the name, email, Wix phone number and the saved draft (or null) for the form.
- `PUT /api/public/rescuer-agreements/signup/:code/draft` keeps the answers of "Save draft" in `rescuer_agreements.form_draft`. Only the form's own questions are kept, at most 30000 characters. The draft is removed when the form is submitted.
- `POST /api/public/rescuer-applications` needs `signupCode` and no password. Without a valid code it answers 403. The code is used up by the application.

The approve and decline routes for the form are in `docs/rescuer-onboarding.md`.

## Bells for Mia

Every active Super Admin gets a bell notification (`server/notifySuperAdmins.js`) when a new request arrives from Wix (`server/wixRescuerForm/notify.js`, types "Rescue Partner Request") and when a partner signs the agreement (type "Agreement Signed"). A form received already had one ("Rescuer Application").

## Emails

Every email comes from "Itty Bitty Kitty Tails", replies go to info@, and it ends "The IBKT team" with the team signature (`server/mail/ibktEmail.js`, `server/mail/ibktSignature.js`). The emails are recorded in the Activity Log and the email log. The agreement emails are in `server/mail/rescuerAgreementEmails.js`:

- the agreement link, sent when Mia approves the request or invites an existing partner
- the signed copy: the signed record as a PDF (`server/mail/signedAgreementPdf.js`) and the agreement PDF, with no link
- a new link to the form, sent by an Admin
- the decline email for a request, in the wording of the forms document (Form A, "After the call"). The decline dialog shows the email as a preview before it is sent (`GET /api/wix-rescuer-submissions/:id/decline-preview`, built by the same function that sends it)

A failed send does not undo a signature. An Admin sees the failure on the request and can send the link again.
