import { CATS } from "../../src/constants/boards/cats.js";
import { CATS_STATUS_OPTIONS } from "../../src/constants/statuses/catsStatuses.js";
import { readinessProblems } from "../../src/constants/catReadiness.js";
import { FLIGHT_STATUS } from "../../src/constants/flights.js";
import { query } from "../database/db.js";
import { listEntries } from "../database/activityStore.js";
import { advertSubject } from "../adverts/group.js";
import { listForChase } from "../catForm/invitations.js";
import { goingHomeContext } from "../goingHome/context.js";
import { missingItems } from "../goingHome/checklist.js";
import * as flightStore from "../flights/store.js";
import { loadDetails, cardOf } from "../flights/view.js";
import { missingCountdown } from "../flights/rules.js";
import { FORM_DEADLINE_DAYS, addDays } from "./rules.js";

// What the daily list of a Rescue Partner is made of (docs/partner-daily-email.md): the tasks the partner owes and the news
// that needs no action. Every function reads for one partner's cats, never writes, and never puts a private detail in a
// line: a cat name, what is needed and a date.

const STATUS = CATS_STATUS_OPTIONS.STATUS;
const DAY_MS = 24 * 60 * 60 * 1000;
// A cat is chased for this long and no longer, like catForm/chase.js, so an abandoned draft is not listed for ever.
const GIVE_UP_DAYS = 60;
// A flight that has not left yet.
const OPEN_FLIGHT = [FLIGHT_STATUS.PLANNING, FLIGHT_STATUS.DATES_SENT, FLIGHT_STATUS.BOOKED];

const some = (items, max = 3) => `${items.slice(0, max).join(", ")}${items.length > max ? ` and ${items.length - max} more` : ""}`;
const names = (list) => (list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0]);

// The cats of a partner that still count (not Archived).
export const ownCatsOf = (cats, rescuerId) => cats.filter((cat) => String(cat.rescuerId) === String(rescuerId) && cat.status !== STATUS.ARCHIVED);

// ---- tasks

function formTasks(cats, now) {
  const tasks = [];

  for (const cat of cats.filter((entry) => entry.status === STATUS.INTAKE && entry.createdAt)) {
    const age = (now - new Date(cat.createdAt).getTime()) / DAY_MS;
    const missing = readinessProblems(cat).map((problem) => (problem.detail ? `${problem.label} (${problem.detail})` : problem.label));

    if (age > GIVE_UP_DAYS || missing.length === 0) continue;

    tasks.push({
      key: `form:${cat.id}`,
      catId: String(cat.id),
      catName: cat.name,
      title: `${cat.name}: finish the form`,
      line: `Still needed: ${some(missing)}.`,
      dueDate: addDays(new Date(cat.createdAt).toISOString(), FORM_DEADLINE_DAYS),
      path: `/rescuer/cats/${cat.id}/form`,
      buttonLabel: `Open ${cat.name}'s form`,
    });
  }

  return tasks;
}

// A foster link that ran out before the foster used it: the partner asks again from the cat's page.
async function fosterLinkTasks(cats, now) {
  const catOf = new Map(cats.map((cat) => [String(cat.id), cat]));
  const tasks = [];
  const seen = new Set();

  for (const invitation of await listForChase()) {
    const cat = catOf.get(String(invitation.catId));

    if (!cat || cat.status !== STATUS.INTAKE || new Date(invitation.expiresAt) > now || seen.has(String(cat.id))) continue;

    seen.add(String(cat.id));
    tasks.push({
      key: `foster:${cat.id}`,
      catId: String(cat.id),
      catName: cat.name,
      title: `${cat.name}: ask the foster again`,
      line: "The link we sent to the foster ran out before it was used.",
      dueDate: null,
      path: "/rescuer/cats",
      buttonLabel: "Open My Cats",
    });
  }

  return tasks;
}

async function goingHomeTasks(cats) {
  const tasks = [];

  for (const cat of cats.filter((entry) => entry.linkedAdopterId && [STATUS.RESERVED, STATUS.ADOPTED].includes(entry.status))) {
    const context = await goingHomeContext(cat.id).catch(() => null);

    if (!context?.approved || context.flightClosed) continue;

    const missing = missingItems(context.items);

    if (missing.length === 0) continue;

    tasks.push({
      key: `goinghome:${cat.id}`,
      catId: String(cat.id),
      catName: cat.name,
      title: `${cat.name}: going home checklist`,
      line: `Still to do: ${some(missing.map((item) => item.label))}.`,
      dueDate: context.dueDate ?? null,
      path: `/rescuer/cats/${cat.id}/going-home`,
      buttonLabel: `Open ${cat.name}'s checklist`,
    });
  }

  return tasks;
}

// The countdown of a cat on a flight (docs/flights.md): due 2 days before the flight, when Mia is told.
async function flightTasks(cats, now) {
  const tasks = [];

  for (const cat of cats) {
    const row = await flightStore.getFlightCat(cat.id).catch(() => null);

    if (row?.state !== "on_flight") continue;

    const flight = await flightStore.getFlight(row.flightId);

    if (!flight?.flightDate || !OPEN_FLIGHT.includes(flight.status)) continue;

    const prep = await flightStore.ensurePrep(row.catId, row.applicationId);
    const [detail] = await loadDetails(flight, [row]);

    if (!detail) continue;

    const missing = missingCountdown(cardOf({ ...detail, prep }, now).countdown);

    if (missing.length === 0) continue;

    tasks.push({
      key: `flight:${cat.id}`,
      catId: String(cat.id),
      catName: cat.name,
      title: `${cat.name}: flight countdown`,
      line: `Before the flight on ${flight.flightDate}: ${some(missing.map((item) => item.label))}.`,
      dueDate: addDays(flight.flightDate, -2),
      path: `/rescuer/cats/${cat.id}/going-home`,
      buttonLabel: `Open ${cat.name}'s countdown`,
    });
  }

  return tasks;
}

// Every open task of a partner's cats: [{ key, catId, catName, title, line, dueDate | null, path, buttonLabel }]. A source that
// fails is logged and left out, so one broken source does not stop the list.
export async function tasksFor(cats, now = Date.now()) {
  const sources = [() => formTasks(cats, now), () => fosterLinkTasks(cats, now), () => goingHomeTasks(cats), () => flightTasks(cats, now)];
  const tasks = [];

  for (const source of sources) {
    try {
      tasks.push(...(await source()));
    } catch (err) {
      console.error("Partner daily list: a source of tasks failed.", err.message);
    }
  }

  return tasks;
}

// ---- news

// What happened to a partner's cats since `since` (an ISO time or a Date) that needs no action: [{ key, text }]. `applications`
// is the list of applications, read once for all partners.
export async function newsFor(cats, { since, applications = [] }) {
  const news = [];
  const sinceMs = new Date(since).getTime();
  const nameOf = new Map(cats.map((cat) => [String(cat.id), cat.name]));

  try {
    // An advert of a bonded group is kept under its lowest cat id, so the groups are found first.
    const groups = new Map();

    for (const cat of cats.filter((entry) => entry.status !== STATUS.INTAKE)) {
      const subject = await advertSubject(cat);

      groups.set(String(subject.id), (subject.cats ?? [subject]).map((member) => member.name));
    }

    const leadIds = [...groups.keys()].map(Number);

    if (leadIds.length) {
      const approved = await query("select distinct cat_id from cat_advert_drafts where status = 'approved' and created_at > $1 and cat_id = any($2::bigint[])", [new Date(sinceMs), leadIds]);

      for (const row of approved.rows) news.push({ key: `advert:${row.cat_id}`, text: `The advert for ${names(groups.get(String(row.cat_id)))} was approved.` });

      const accepted = await query("select distinct cat_id from cat_form_checkins where status = 'accepted' and decided_at > $1 and cat_id = any($2::bigint[])", [new Date(sinceMs), leadIds]);

      for (const row of accepted.rows) news.push({ key: `update:${row.cat_id}`, text: `We received your update for ${names(groups.get(String(row.cat_id)))}. Thank you.` });
    }
  } catch (err) {
    console.error("Partner daily list: the advert news failed.", err.message);
  }

  for (const application of applications) {
    const mine = (application.linkedCatIds ?? []).map(String).filter((id) => nameOf.has(id));

    if (mine.length && application.createdAt && new Date(application.createdAt).getTime() > sinceMs) {
      news.push({ key: `application:${application.id}`, text: `${names(mine.map((id) => nameOf.get(id)))} has a new adoption application.` });
    }
  }

  for (const cat of cats.filter((entry) => entry.status === STATUS.ADOPTED)) {
    try {
      const entries = await listEntries({ limit: 20, boardId: CATS.BOARD_ID, itemId: cat.id });
      const adopted = entries.find((entry) => /status/i.test(entry.fieldChanged ?? "") && entry.newValue === STATUS.ADOPTED && Date.parse(`${entry.date}T${entry.time ?? "00:00:00"}Z`) > sinceMs);

      if (adopted) news.push({ key: `adopted:${cat.id}`, text: `${cat.name} was adopted. Thank you for everything you did.` });
    } catch (err) {
      console.error("Partner daily list: the adopted news failed.", err.message);
    }
  }

  return news;
}
