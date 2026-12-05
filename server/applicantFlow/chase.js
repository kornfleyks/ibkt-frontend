import { isDatabaseEnabled } from "../database/db.js";
import { isDatabaseBoard } from "../database/switches.js";
import { getApplication } from "../applications.js";
import { waitingLinks, replaceCode, recordReminder, markEscalated } from "../applicantLinks/store.js";
import { sendApplicantEmail } from "../mail/applicantEmails.js";
import { FIRST_NAME, notifyApplication } from "./common.js";

// The automatic chasing of what an applicant or a referee was asked for and has not sent (client brief,
// 30 Nov 2026: referees are "chased"; docs/application-flow.md). The timing is not in the brief, so it
// follows the post-adoption check-ins: a reminder every 3 days, at most 3, and then the application's
// Case Owner and Mia are told once, so a person takes over. Each reminder carries a new link and the old
// one stops working, as for the cat form. A step happens once: the reminder count is stored.

const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_CHECK_DELAY_MS = 4 * 60 * 1000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const REMINDER_EVERY_DAYS = 3;
const MAX_REMINDERS = 3;
const PURPOSES = ["form2", "video", "referee"];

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

const WHAT = { form2: "the second form", video: "the home video", referee: "a reference" };

export async function runApplicantChase(now = Date.now()) {
  if (!isDatabaseEnabled() || !isDatabaseBoard("applications")) return { reminded: 0, escalated: 0 };

  const links = await waitingLinks({ purposes: PURPOSES, olderThan: new Date(now - REMINDER_EVERY_DAYS * DAY_MS) });
  const result = { reminded: 0, escalated: 0 };

  for (const { type, link } of planApplicantChase(links, now)) {
    try {
      const application = await getApplication(link.applicationId);

      if (!application) continue;

      if (type === "escalate") {
        await markEscalated(link.id);
        await notifyApplication({
          application,
          message: `${link.recipientName || application.name} has not sent ${WHAT[link.purpose]} after ${MAX_REMINDERS} reminders. Please follow up.`.slice(0, 255),
        });
        result.escalated += 1;
        continue;
      }

      if (!link.email) continue;

      // Counted first: a failed send is not retried every 6 hours, and the next reminder is 3 days away.
      await recordReminder(link.id);

      const { code } = await replaceCode(link.id, link.purpose);
      const sent = await sendApplicantEmail(
        link.purpose === "referee"
          ? { template: "refereeReminder", applicationId: application.id, to: link.email, fields: { refereeFirst: FIRST_NAME(link.recipientName), applicantName: application.name, code } }
          : { template: "applicantReminder", applicationId: application.id, to: link.email, fields: { first: FIRST_NAME(application.name), kind: link.purpose, code } },
      );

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
