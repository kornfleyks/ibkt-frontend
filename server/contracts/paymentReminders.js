import { TRAVEL_STATUS_OPTIONS } from "../../src/constants/statuses/travelStatuses.js";
import { ACTIVE_APPLICATIONS_STATUS_OPTIONS } from "../../src/constants/statuses/activeApplicationsStatuses.js";
import { isDatabaseEnabled } from "../database/db.js";
import { isDatabaseBoard } from "../database/switches.js";
import { getApplication } from "../applications.js";
import { travelStore } from "../travel/store.js";
import { notifyApplication } from "../applicantFlow/common.js";
import * as store from "./store.js";

// The follow-up of an adoption fee that is still pending after the contract is signed (docs/contracts.md). Staff only:
// nothing is emailed to the adopter. The contract says the fee for an international adoption is only payable once the cat
// has cleared customs and arrived, so for an application with a Travel record the clock starts when the flight is marked
// Completed, and for one without it starts when the contract is signed. The Case Owner and the Super Admins get a notification
// 3 days after that, and again every 7 days, at most 3 times. The timing is not in the brief; it is a draft for Mia. Each
// notification is claimed in the database first, so a restart or two servers never send twice.

const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_AFTER_DAYS = 3;
const REPEAT_EVERY_DAYS = 7;
export const MAX_PAYMENT_NOTICES = 3;
const FIRST_CHECK_DELAY_MS = 6 * 60 * 1000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const PENDING = ACTIVE_APPLICATIONS_STATUS_OPTIONS.PAYMENT_STATUS.PENDING;

// Whether the fee is due to be chased: the status is Pending, and when the cat flies, the flight is completed.
export function isFeeDue({ application, travel }) {
  if (application.paymentStatus !== PENDING) return false;

  return !travel || travel.status === TRAVEL_STATUS_OPTIONS.STATUS.COMPLETED;
}

// Whether a staff notification is due now. `row` is { paymentDueFrom, paymentNotices, lastPaymentNoticeAt } (ISO dates).
export function isNoticeDue(row, now = Date.now()) {
  if (!row.paymentDueFrom || row.paymentNotices >= MAX_PAYMENT_NOTICES) return false;

  if (row.paymentNotices === 0) return now - new Date(row.paymentDueFrom).getTime() >= FIRST_AFTER_DAYS * DAY_MS;

  return now - new Date(row.lastPaymentNoticeAt).getTime() >= REPEAT_EVERY_DAYS * DAY_MS;
}

export async function runPaymentReminders(now = Date.now()) {
  if (!isDatabaseEnabled() || !isDatabaseBoard("applications")) return { notified: 0 };

  let notified = 0;

  for (const contract of await store.signedContractsToFollow()) {
    try {
      const application = await getApplication(contract.applicationId);

      if (!application) continue;

      const travel = await travelStore().findByApplication(application.id).catch(() => null);

      if (!isFeeDue({ application, travel })) continue;

      const row = contract.paymentDueFrom ? contract : await store.startPaymentClock(contract.id);

      if (!isNoticeDue(row, now)) continue;

      // Claimed first, so the same notice is never sent twice.
      if (!(await store.claimPaymentNotice(contract.id, row.paymentNotices))) continue;

      const signed = new Date(contract.signedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

      await notifyApplication({
        application,
        message: `The adoption fee of ${application.name} is still pending. The contract was signed on ${signed}. Please check for the payment.`.slice(0, 255),
      });
      notified += 1;
    } catch (err) {
      console.error(`Payment reminders: contract ${contract.id} failed.`, err.message);
    }
  }

  return { notified };
}

let timer = null;

export function startPaymentReminders() {
  if (timer) return;

  const run = () =>
    runPaymentReminders()
      .then((result) => result.notified > 0 && console.log(`Payment reminders: ${result.notified} notified.`))
      .catch((err) => console.error("Payment reminders failed.", err.message));

  setTimeout(run, FIRST_CHECK_DELAY_MS).unref();
  timer = setInterval(run, CHECK_INTERVAL_MS);
  timer.unref();
}
