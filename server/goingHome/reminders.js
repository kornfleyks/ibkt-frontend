import { CATS_STATUS_OPTIONS } from "../../src/constants/statuses/catsStatuses.js";
import { isDatabaseEnabled } from "../database/db.js";
import { isDatabaseBoard } from "../database/switches.js";
import { listCats } from "../cats.js";
import { partnerOf } from "../catForm/partner.js";
import { sendChecklistEmail } from "../mail/goingHomeEmails.js";
import { notifyApplication } from "../applicantFlow/common.js";
import { goingHomeContext } from "./context.js";
import { missingItems, planReminders } from "./checklist.js";
import * as store from "./store.js";

// The chasing of the rescuer checklist (client brief, 30 Nov 2026, 4.2: due 2 weeks before the flight, with reminders,
// anything missing flagged to Mia; docs/going-home.md). For every cat whose adoption is confirmed and whose flight is not
// over:
//   - the Rescue Partner gets the checklist once, when the adoption is confirmed;
//   - reminders go out 7 days, 3 days and on the day it is due (planReminders in checklist.js);
//   - after the due date Mia and the Case Owner are told once, and the partner is reminded every 3 days, up to 3 times.
// Each step is claimed in the database first, so a restart or two servers never send twice. The timing is not in the brief:
// it follows the other chasers.

const CAT_STATUS = CATS_STATUS_OPTIONS.STATUS;
const FIRST_CHECK_DELAY_MS = 5 * 60 * 1000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

const goingHomeCat = (cat) => cat.linkedAdopterId && cat.rescuerId && [CAT_STATUS.RESERVED, CAT_STATUS.ADOPTED].includes(cat.status);

export async function runGoingHomeReminders(now = Date.now()) {
  if (!isDatabaseEnabled() || !isDatabaseBoard("cats") || !isDatabaseBoard("applications")) return { notices: 0, reminders: 0, flags: 0 };

  const result = { notices: 0, reminders: 0, flags: 0 };
  const cats = (await listCats()).filter(goingHomeCat);

  for (const cat of cats) {
    try {
      await remindCat(cat, now, result);
    } catch (err) {
      console.error(`Going home: the checklist of cat ${cat.id} failed.`, err.message);
    }
  }

  return result;
}

// The checklist steps of one cat that are due now. Also run as soon as a Rescue Partner is linked to a cat whose adoption
// is already approved, so the first email goes then and not up to 6 hours later (client test of 9 Dec 2026).
export async function checkGoingHomeNow(cat) {
  if (!isDatabaseEnabled() || !isDatabaseBoard("cats") || !isDatabaseBoard("applications") || !goingHomeCat(cat)) return;

  try {
    await remindCat(cat, Date.now(), { notices: 0, reminders: 0, flags: 0 });
  } catch (err) {
    console.error(`Going home: the checklist of cat ${cat.id} failed.`, err.message);
  }
}

async function remindCat(cat, now, result) {
  const context = await goingHomeContext(cat.id);

  if (!context?.approved || context.flightClosed) return;

  const actions = planReminders({ row: context.row, items: context.items, travelDate: context.travel?.travelDate, now });

  if (actions.length === 0) return;

  const partner = await partnerOf(cat.rescuerId);
  const missing = missingItems(context.items);
  const flightDate = context.travel?.travelDate;

  // Claimed only when there is a partner to email: a partner linked or given a login later still gets the first email.
  if (actions.includes("firstNotice") && partner && (await store.recordFirstNotice(cat.id))) {
    await sendChecklistEmail({ kind: "notice", cat, partner, flightDate, dueDate: context.dueDate, missing });
    result.notices += 1;
  }

  // A reminder is counted before it is sent: a failed send is not tried again every 6 hours, and the next one is days away.
  if (actions.includes("remind") && partner) {
    await store.recordReminder(cat.id);

    const sent = await sendChecklistEmail({ kind: "reminder", cat, partner, flightDate, dueDate: context.dueDate, missing, overdue: Boolean(context.dueDate) && context.dueDate < new Date(now).toISOString().slice(0, 10) });

    if (sent.status === "sent") result.reminders += 1;
  }

  if (actions.includes("flagMia") && (await store.recordFlag(cat.id))) {
    await notifyApplication({
      application: context.application,
      message: `The checklist for ${cat.name} was due ${context.dueDate} and is missing: ${missing.map((item) => item.label).join(", ")}.`.slice(0, 255),
    });
    result.flags += 1;
  }
}

let timer = null;

export function startGoingHomeReminders() {
  if (timer) return;

  const run = () =>
    runGoingHomeReminders()
      .then((result) => result.notices + result.reminders + result.flags > 0 && console.log(`Going home: ${result.notices} notice(s), ${result.reminders} reminder(s), ${result.flags} flag(s).`))
      .catch((err) => console.error("Going home reminders failed.", err.message));

  setTimeout(run, FIRST_CHECK_DELAY_MS).unref();
  timer = setInterval(run, CHECK_INTERVAL_MS);
  timer.unref();
}
