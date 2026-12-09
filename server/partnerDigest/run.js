import { isDatabaseEnabled } from "../database/db.js";
import { isDatabaseBoard } from "../database/switches.js";
import { listCats } from "../cats.js";
import { listApplications } from "../applications.js";
import { partnerOf } from "../catForm/partner.js";
import { sendPartnerDigestEmail } from "../mail/partnerDigestEmail.js";
import { SEND_HOUR_UTC, dayOf, orderTasks } from "./rules.js";
import { ownCatsOf, tasksFor, newsFor } from "./sources.js";
import { claimDay, recordSent, lastSentAt, doneOn } from "./store.js";

// The daily list for the Rescue Partners (client brief, 8 Dec 2026; docs/partner-daily-email.md). Each partner gets one email a day, at
// 9am UAE time (05:00 UTC) or at the first run after that on the same day, and only on a day when there is something in it. It
// replaces the separate reminders to the partner (days 3 and 6, and the foster link that ran out) of catForm/chase.js. Each partner
// and day is claimed in the database first, so a restart or two servers never send it twice.

const HOUR_MS = 60 * 60 * 1000;
const FIRST_CHECK_DELAY_MS = 7 * 60 * 1000;
const NEWS_WINDOW_MS = 24 * HOUR_MS;

// Runs the job once. Resolves to { partners, sent, empty, failed }.
export async function runPartnerDigest({ now = Date.now() } = {}) {
  const stats = { partners: 0, sent: 0, empty: 0, failed: 0 };

  if (!isDatabaseEnabled() || !isDatabaseBoard("cats") || new Date(now).getUTCHours() < SEND_HOUR_UTC) return stats;

  const day = dayOf(now);
  const cats = await listCats();
  const rescuerIds = [...new Set(cats.filter((cat) => cat.rescuerId).map((cat) => String(cat.rescuerId)))];
  const done = await doneOn(day);
  let applications = null;

  for (const rescuerId of rescuerIds) {
    if (done.has(rescuerId)) continue;

    try {
      const partner = await partnerOf(rescuerId);
      const own = ownCatsOf(cats, rescuerId);

      if (!partner || own.length === 0) continue;

      stats.partners += 1;
      applications ??= await listApplications();

      const tasks = orderTasks(await tasksFor(own, now), day);
      const since = (await lastSentAt(rescuerId)) ?? new Date(now - NEWS_WINDOW_MS).toISOString();
      const news = await newsFor(own, { since, applications });

      if (tasks.length === 0 && news.length === 0) {
        stats.empty += 1;
        continue;
      }

      if (!(await claimDay(rescuerId, day))) continue;

      const sent = await sendPartnerDigestEmail({ rescuerId, email: partner.email, firstName: partner.firstName, tasks, news });

      if (sent.status === "sent") {
        await recordSent(rescuerId, day);
        stats.sent += 1;
      } else {
        stats.failed += 1;
        console.error(`Partner daily list: the email for rescuer ${rescuerId} was not sent (${sent.status}${sent.error ? `: ${sent.error}` : ""}).`);
      }
    } catch (err) {
      console.error(`Partner daily list: rescuer ${rescuerId} failed.`, err.message);
    }
  }

  return stats;
}

let timer = null;

// Checked every hour: the list goes out in the first run from 05:00 UTC, and a server that was down at 9am catches up the same day.
export function startPartnerDigest() {
  if (timer || !isDatabaseEnabled() || !isDatabaseBoard("cats")) return;

  const run = () =>
    runPartnerDigest()
      .then((stats) => (stats.sent || stats.failed) && console.log("Partner daily list:", JSON.stringify(stats)))
      .catch((err) => console.error("Partner daily list failed.", err.message));

  setTimeout(run, FIRST_CHECK_DELAY_MS).unref?.();
  timer = setInterval(run, HOUR_MS);
  timer.unref?.();
}
