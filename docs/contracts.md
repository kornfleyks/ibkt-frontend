# Adoption Contracts

Status: built 2026-12-06 (with the chasing and the fee follow-up) for row 4.1 of Mia's 30 Nov 2026 brief. The text, the PDF writer, the layout and the rules were tested without the database. The database layer, the routes, the emails and the screens have not been run against a real application.

## What it does

Once an application is approved and a cat (or two) is matched, the Contracts tab of the application has an "Adoption contract" card. It makes the Pet Adoption Agreement from the record in two steps.

1. **Draft.** A PDF marked DRAFT, emailed to the adopter the same day to read. It cannot be signed.
2. **Final.** A PDF signed for IBKT (the typed name of the volunteer who sends it, with the date), emailed with a button that opens the contract online. The adopter types their full name, agrees, and signs. Oriel keeps the signed PDF on the application and emails the adopter a copy.

The statuses of the existing Contracts tab follow the steps: Draft Contract Generated, Final Contract Sent and Signed Contract Received are set to Yes, and each PDF is stored in the Contract File column with its document type.

## What staff type

- The **law**: England and Wales or Scotland. Oriel suggests one from the address and the volunteer confirms it. Northern Ireland and other countries are not covered.
- The **adoption fee**, in pounds. It is one fee for the application, also for two cats, as in the Jotform contract. It is kept on the application's Adoption Fee field.
- An optional personal note in the email.

"Preview" shows the PDF before anything is sent. The final contract can only be sent after a draft was sent, and the law and fee are taken from the draft unless they are changed.

## The wording

The terms are copied word for word from the two Jotform contract forms (England and Wales 203072984903054, Scotland 220265883187362) into `server/contracts/terms.js`. They are identical except for the last clause, which names the law and the courts. Two cats use the same terms, with both cats named in the first clause.

Jotform's data had lost the pound sign and the quotation marks, so those were restored. The spelling and grammar slips of the original are kept until Mia changes them, for example "A local VAT maybe applicable", "understand's", "cleared customs and received" and the repeated words in the clause about surrendering the pet. Mia must read and approve the wording, because the adopter signs it.

## Who may do what

- Admins and the application's Case Owner can see the card, preview and send, the same people who can use the other application tabs.
- The adopter needs no account. The code in the address is the only credential, and only its hash is stored (purpose `contract`, 30 days). A new final contract revokes the earlier link.
- A contract is signed once. The signature is claimed atomically, and it is given back if the signed PDF cannot be saved, so the adopter can try again.

## The fee

- **When the final contract is sent**, Payment Required is set to GBP and Payment Status to Pending, only where they are empty, as the Jotform import did. A status that is already Paid or Refunded, or a currency such as AED, is never changed.
- **When the fee arrives**, staff set the status to Paid on the Payments tab, and Oriel fills in today's date. The contract card shows this as a fourth step, "Fee paid".
- **When the fee stays pending**, the Case Owner and the Super Admins get a notification (`server/contracts/paymentReminders.js`, every 6 hours with the other background jobs). Nothing is emailed to the adopter. The contract says the fee for an international adoption is only payable once the cat has cleared customs and arrived, so the clock starts when the contract is signed for an application without a Travel record, and when the flight is marked Completed for one with a Travel record. The first notification comes 3 days after the clock starts, then one every 7 days, at most 3. The timing is not in the brief and is a draft for Mia. Each notification is claimed in the database first (`payment_notices` on `adoption_contracts`), so a restart never repeats one.

## Chasing

An adopter who has not signed the final contract is reminded by `server/applicantFlow/chase.js`: every 3 days with a new link (the old one stops working), up to 3 times, and then the Case Owner and Mia are told once. It stops when the contract is signed or a newer final contract replaces it. The wording of the reminder is a draft until Mia approves it.

## Settings

The bank account that the fee is paid into is financial data, so it is not in the repository. These server settings are required, and the card says what is missing and refuses to make a contract without them.

| Setting | Meaning |
|---|---|
| `CONTRACT_BANK_NAME` | The bank |
| `CONTRACT_BANK_ACCOUNT_NAME` | The name of the account |
| `CONTRACT_BANK_ACCOUNT_NUMBER` | The account number |
| `CONTRACT_BANK_SORT_CODE` | The sort code |
| `CONTRACT_AGENCY_EMAIL` | Optional, default info@IttyBittyKittyTails.com |
| `CONTRACT_AGENCY_PHONE` | Optional, shown in the "Adoption Agency Details" |
| `CONTRACT_AGENCY_ADDRESS` | Optional, shown in the "Adoption Agency Details" |

The database table is `adoption_contracts` (`server/scripts/databaseSchema.js`, run on each database, also for the three columns of the fee follow-up). It keeps the agreed text, so the signed copy is the text the adopter saw, even if the template changes later. The bank details are part of that saved text.

## Files

- Server: `server/contracts/` (`terms.js`, `build.js`, `pdf.js`, `settings.js`, `store.js`, `routes.js`), `storeContractFile` in `server/contracts.js`, the templates `contractDraft`, `contractFinal` and `contractSigned` in `server/mail/applicantEmails.js`.
- Screens: `src/components/ActiveApplications/Workspace/AdoptionContractCard.jsx` (in the Contracts tab), `src/pages/ApplicantLinks/ContractPage.jsx` (`/contract/:code`), `src/services/AdoptionContractService.js`.

## Not built

- Northern Ireland, the USA and the UAE (the UAE form has its own agreement).
- A signature picture for IBKT. The IBKT side is a typed name and a date.
- A reminder to the adopter about the fee. Only staff are told.

## Cat documents and the draft (client decision of 9 Dec 2026)

- The contract names each cat with its Oriel ID (C-0127). The draft leaves the microchip number empty, because it is often not known yet. The final contract shows it.
- The draft email attaches each cat's vet reports (the Medical Documents files of the cat). The final contract email attaches the passport pages (the Passport file). The files are read from Monday at send time, at most 20 MB in all (`server/contracts/catDocuments.js`). A file that cannot be read is left out and named in the warning that staff see after sending.
- The email never mentions a missing document. The confirmation before sending says which documents are attached and warns when a cat has none.
