import { isDatabaseEnabled } from "../database/db.js";
import { isDatabaseBoard } from "../database/switches.js";
import { getApplication } from "../applications.js";
import { waitingLinks, replaceCode, recordReminder, markEscalated, markUsed } from "../applicantLinks/store.js";
import { sendApplicantEmail } from "../mail/applicantEmails.js";
import { sendFosterReminderEmail, sendFosterStalledEmail } from "../mail/goingHomeEmails.js";
import { currentContract } from "../contracts/store.js";
import { goingHomeContext } from "../goingHome/context.js";
import { partnerOf } from "../catForm/partner.js";
import { appLink } from "../mail/rescuerEmails.js";
import { FIRST_NAME, notifyApplication } from "./common.js";

// The automatic chasing of what an applicant or a referee was asked for and has not sent (client brief,
// 30 Nov 2026: referees are "chased"; docs/application-flow.md). The timing is not in the brief, so it
// follows the post-adoption check-ins: a reminder every 3 days, at most 3, and then the application's
// Case Owner and Mia are told once, so a person takes over. Each reminder carries a new link and the old
// one stops working, as for the cat form. A step happens once: the reminder count is stored.
//
// Two more things are chased the same way: the final adoption contract that the adopter has not signed (docs/contracts.md),
// and the going-home list that a foster has not filled in (docs/going-home.md). A link whose subject is no longer waiting
// (the contract is signed or was replaced, the foster has finished or the Rescue Partner confirmed the list) is closed and
// never chased. When the reminders run out for a foster, the Rescue Partner who invited them is emailed as well, because
// they are the person who can follow up.

const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_CHECK_DELAY_MS = 4 * 60 * 1000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const REMINDER_EVERY_DAYS = 3;
const MAX_REMINDERS = 3;
const PURPOSES = ["form2", "video", "referee", "contract", "goinghome"];

// What to do for each waiting link: [{ type: "remind" | "escalate", link }]. No side effects, so the timing is
// easy to test.
export function planApplicantChase(links, now = Date.now()) {
  const actions = [];

  for (const link of links) {
    const lastAt = new Date(link.lastReminderAt ?? link.createdAt).getTime();

    if ((now - lastAt) / DAY_MS < REMINDER_EVERY_DAYS) continue;

    if (link.remindersSent < MAX_REMINDERS) actions.push({ type: "remind", link });
    else if (!link.escalatedAt) actions.push({ type: "escalate", link });
  }

  return actions;
}

const WHAT = { form2: "the second form", video: "the home video", referee: "a reference", contract: "the signed adoption contract", goinghome: "the going-home list" };

// A final contract waits for the adopter when it was sent and is not signed. `row` is the current final contract or null.
export const isContractWaiting = (row) => Boolean(row?.sentAt) && !row.signedAt;

// A going-home list waits for the foster while the adoption is confirmed, the flight is not over and the list is still with the
// foster. `context` is the going-home context of the cat or null.
export const isFosterWaiting = (context) => Boolean(context?.approved) && !context.flightClosed && context.row.listStatus === "with_foster";

// Whether the link's subject still waits for an answer: { waiting, context? }. `context` is the going-home context of a foster link.
async function stillWaiting(link, application) {
  if (link.purpose === "contract") return { waiting: isContractWaiting(await currentContract(application.id, "final")) };

  if (link.purpose === "goinghome") {
    const context = link.catId ? await goingHomeContext(link.catId) : null;

    return { waiting: isFosterWaiting(context), context };
  }

  return { waiting: true };
}

// The text told to the Case Owner and Mia when the reminders have run out.
export function escalationMessage(link, application, context) {
  if (link.purpose === "goinghome") return `The foster has not filled in the going-home list for ${context.cat.name} after ${MAX_REMINDERS} reminders. The Rescue Partner was asked to follow up.`;
  if (link.purpose === "contract") return `${application.name} has not signed the adoption contract after ${MAX_REMINDERS} reminders. Please follow up.`;

  return `${link.recipientName || application.name} has not sent ${WHAT[link.purpose]} after ${MAX_REMINDERS} reminders. Please follow up.`;
}

// Sends the reminder of a link with a new code. Resolves to { status }.
async function remind(link, application, context, code) {
  if (link.purpose === "referee") return sendApplicantEmail({ template: "refereeReminder", applicationId: application.id, to: link.email, fields: { refereeFirst: FIRST_NAME(link.recipientName), applicantName: application.name, code } });

  if (link.purpose === "goinghome") return sendFosterReminderEmail({ cat: context.cat, fosterName: link.recipientName, email: link.email, url: appLink(`/going-home/${encodeURIComponent(code)}`) });

  return sendApplicantEmail({ template: "applicantReminder", applicationId: application.id, to: link.email, fields: { first: FIRST_NAME(application.name), kind: link.purpose, code } });
}

export async function runApplicantChase(now = Date.now()) {
  if (!isDatabaseEnabled() || !isDatabaseBoard("applications")) return { reminded: 0, escalated: 0 };

  const links = await waitingLinks({ purposes: PURPOSES, olderThan: new Date(now - REMINDER_EVERY_DAYS * DAY_MS) });
  const result = { reminded: 0, escalated: 0 };

  for (const { type, link } of planApplicantChase(links, now)) {
    try {
      const application = await getApplication(link.applicationId);

      if (!application) continue;

      const { waiting, context } = await stillWaiting(link, application);

      // Nothing is waiting for this link any more: it leaves the queue.
      if (!waiting) {
        await markUsed(link.id);
        continue;
      }

      if (type === "escalate") {
        await markEscalated(link.id);
        await notifyApplication({ application, message: escalationMessage(link, application, context).slice(0, 255) });

        if (link.purpose === "goinghome") {
          const partner = context.cat.rescuerId ? await partnerOf(context.cat.rescuerId) : null;

          if (partner) await sendFosterStalledEmail({ cat: context.cat, partner, fosterName: link.recipientName ?? "" });
        }

        result.escalated += 1;
        continue;
      }

      if (!link.email) continue;

      // Counted first: a failed send is not retried every 6 hours, and the next reminder is 3 days away.
      await recordReminder(link.id);

      const { code } = await replaceCode(link.id, link.purpose);
      const sent = await remind(link, application, context, code);

      if (sent.status === "sent") result.reminded += 1;
    } catch (err) {
      console.error(`Applicant chase: link ${link.id} failed.`, err.message);
    }
  }

  return result;
}

let timer = null;

export function startApplicantChase() {
  if (timer) return;

  const run = () =>
    runApplicantChase()
      .then((result) => result.reminded + result.escalated > 0 && console.log(`Applicant chase: ${result.reminded} reminded, ${result.escalated} escalated.`))
      .catch((err) => console.error("Applicant chase failed.", err.message));

  setTimeout(run, FIRST_CHECK_DELAY_MS).unref();
  timer = setInterval(run, CHECK_INTERVAL_MS);
  timer.unref();
}
