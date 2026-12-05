# Oriel's own web address and a friendlier sender

Status: prepared 2026-12-05 (client brief, 2 Dec 2026). Nothing changes for the people using Oriel until the steps below are done. The steps outside the repository (DNS in Wix, GitHub settings, Render settings) need the owner of each.

Today partners get links to `kornfleyks.github.io/ibkt-frontend` and emails from `postmaster@mg.ittybittykittytails.com`. Mia asks for Oriel on an IBKT address (for example `oriel.ittybittykittytails.com`) and a friendlier sender (for example `hello@mg.ittybittykittytails.com`).

## The sender (a Render setting only)

On Render set `MAIL_FROM_ADDRESS=hello@mg.ittybittykittytails.com`. The sender name stays "Itty Bitty Kitty Tails" and replies still go to `MAIL_REPLY_TO` (info@ittybittykittytails.com). Mailgun already sends for `mg.ittybittykittytails.com`, so any name before the @ is accepted. Redeploy or restart the server, then send one test email (for example "Forgot password").

## The web address

1. **Mia, in Wix (the DNS of ittybittykittytails.com):** add one record: type CNAME, host `oriel`, value `kornfleyks.github.io`. Wix may take a few hours to publish it. (If Mia prefers another name, use it in every step below.)
2. **GitHub, repository Settings, Pages:** set the custom domain to `oriel.ittybittykittytails.com` and, when GitHub offers it, tick "Enforce HTTPS". GitHub makes the certificate after the DNS record works.
3. **GitHub, repository Settings, Variables:** add the repository variable `PAGES_BASE` with the value `/`. The workflow (`.github/workflows/main.yml`) builds with `/ibkt-frontend/` when it is not set. Do this at the same time as step 2, and run the workflow again (push, or "Run workflow"), because the app built for `/` does not work on `kornfleyks.github.io/ibkt-frontend`.
4. **Render, environment:**
   - `APP_BASE_URL=https://oriel.ittybittykittytails.com` (the links in every email).
   - `ALLOWED_ORIGIN` takes a comma-separated list: add `https://oriel.ittybittykittytails.com` and keep `https://kornfleyks.github.io` until the old address is no longer used.
5. Links already sent keep the old address, so keep the old site working for the 7 days the sign-in links and 3 to 21 days the other links last, or send fresh links. After that `ALLOWED_ORIGIN` can drop the old address.

## Check

Open the new address, sign in, and open one link from a fresh invitation email. The links in emails must start with the new address.
