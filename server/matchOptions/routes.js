import { CATS_STATUS_OPTIONS } from "../../src/constants/statuses/catsStatuses.js";
import { ACTIVE_APPLICATIONS_STATUS_OPTIONS } from "../../src/constants/statuses/activeApplicationsStatuses.js";
import { buildBondedGroups } from "../../src/utils/bondedGroups.js";
import { isDatabaseBoard } from "../database/switches.js";
import { actorOf, send, InputError } from "../database/boardRecords.js";
import { StoreError } from "../database/boardStore.js";
import { listCats, changeCat } from "../cats.js";
import { getApplication, changeApplication, linkedCatAllowsMultiple } from "../applications.js";
import * as store from "./store.js";

// The match options of an application (client decision of 9 Dec 2026). The team puts forward one or more cats, each a
// single cat or a whole bonded group, without reserving them. "Choose this one" makes the option the match: its cats
// become the application's Linked Cat and are set to Reserved, and the other options are released. Linked Cat keeps
// meaning the chosen cat or bonded group, so every other screen reads the match as before.
//
// Every staff member may use these routes, as every staff member may use the Matching page.
//
//   GET    /api/match-options                                  the open options of every application
//   GET    /api/applications/:id/match-options                 the open options of one application
//   POST   /api/applications/:id/match-options                 { catIds }  adds an option
//   DELETE /api/applications/:id/match-options/:optionId       releases an option
//   POST   /api/applications/:id/match-options/:optionId/choose { matchConfidence }  makes it the match

const { STATUS } = CATS_STATUS_OPTIONS;
const CONFIDENCE = Object.values(ACTIVE_APPLICATIONS_STATUS_OPTIONS.MATCH_CONFIDENCE);

const isFree = (cat) => cat.status === STATUS.ADOPTION_READY && !cat.linkedAdopterId;
const sameIds = (a, b) => a.length === b.length && [...a].map(String).sort().join() === [...b].map(String).sort().join();

// The bonded group that holds exactly `catIds`, else null. A bonded group is only matched whole.
function groupOf(cats, catIds) {
  const group = buildBondedGroups(cats).find((candidate) => candidate.cats.some((cat) => String(cat.id) === String(catIds[0])));

  return group && sameIds(group.cats.map((cat) => cat.id), catIds) ? group : null;
}

// An option as the screens show it: its cats with their names, and whether it can still be chosen.
function describe(option, catsById) {
  const cats = option.catIds.map((id) => catsById.get(id)).filter(Boolean);
  const unavailable = cats.length !== option.catIds.length || !cats.every(isFree);

  return { ...option, cats: cats.map((cat) => ({ id: String(cat.id), name: cat.name, status: cat.status })), available: !unavailable };
}

async function catsById() {
  return new Map((await listCats()).map((cat) => [String(cat.id), cat]));
}

async function optionsOf(applicationId) {
  const byId = await catsById();

  return (await store.openOptions(applicationId)).map((option) => describe(option, byId));
}

async function allOptions() {
  const [byId, byApplication] = await Promise.all([catsById(), store.openOptionsByApplication()]);

  return Object.fromEntries(Object.entries(byApplication).map(([id, options]) => [id, options.map((option) => describe(option, byId))]));
}

async function openApplication(id) {
  const application = await getApplication(id);

  if (!application) throw new StoreError("This application no longer exists.", 404);

  return application;
}

async function addOption(req) {
  const application = await openApplication(req.params.id);
  const catIds = Array.isArray(req.body?.catIds) ? req.body.catIds.map(String).filter((id) => /^\d+$/.test(id)) : [];

  if (catIds.length === 0) throw new InputError("Choose a cat.");
  if (application.linkedCatIds.length > 0) throw new StoreError(`${application.name} already has a chosen match. Unmatch first to add options.`, 409);

  const cats = await listCats();
  const group = groupOf(cats, catIds);

  if (!group) throw new StoreError("A bonded group is only matched whole. The list has changed: close the dialog to refresh it.", 409);
  if (!group.cats.every(isFree)) throw new StoreError(`${group.cats.filter((cat) => !isFree(cat)).map((cat) => cat.name).join(" and ")} can no longer be matched.`, 409);

  const open = await store.openOptions(application.id);

  if (open.some((option) => sameIds(option.catIds, catIds))) throw new StoreError("This option is already on the list.", 409);

  await store.addOption({ applicationId: application.id, catIds, by: actorOf(req) });

  return optionsOf(application.id);
}

async function releaseOption(req) {
  const application = await openApplication(req.params.id);

  if (!(await store.releaseOption(application.id, req.params.optionId, actorOf(req)))) throw new StoreError("This option is no longer on the list.", 409);

  return optionsOf(application.id);
}

// Makes an option the match. The cats are checked again, because an option never reserved them: another application may
// have been matched with them since.
async function chooseOption(req) {
  const actor = actorOf(req);
  const matchConfidence = req.body?.matchConfidence;

  if (!CONFIDENCE.includes(matchConfidence)) throw new InputError("Choose the Match Confidence.");

  const application = await openApplication(req.params.id);

  if (application.linkedCatIds.length > 0) throw new StoreError(`${application.name} is already matched with ${application.linkedCatName}.`, 409);

  const option = (await store.openOptions(application.id)).find((item) => item.id === String(req.params.optionId));

  if (!option) throw new StoreError("This option is no longer on the list.", 409);

  const group = groupOf(await listCats(), option.catIds);

  if (!group) throw new StoreError("The bonded group of this option has changed. Remove it and add the cats again.", 409);
  if (!group.cats.every(isFree)) throw new StoreError(`${group.cats.filter((cat) => !isFree(cat)).map((cat) => cat.name).join(" and ")} can no longer be matched. Remove this option.`, 409);
  if (option.catIds.length > 1 && !(await linkedCatAllowsMultiple())) {
    throw new StoreError("A bonded group can't be chosen yet: the application's Linked Cat column on Monday only allows one item. Turn on multiple items for that column, then try again.", 409);
  }

  // The claim stops a second person choosing another option of the same application at the same moment.
  if (!(await store.chooseOption(application.id, option.id, actor))) throw new StoreError("This option is no longer on the list.", 409);

  try {
    await changeApplication(actor, application.id, { linkedCatIds: option.catIds, matchConfidence });
  } catch (err) {
    await store.unchooseOption(option.id).catch(() => {});
    throw err;
  }

  await store.releaseAll(application.id, actor);

  // The match is saved. A cat that could not be set to Reserved is reported, so the team can set it on the cat's page.
  const failed = [];

  for (const cat of group.cats) {
    try {
      await changeCat(actor, cat.id, { status: STATUS.RESERVED }, { alone: true });
    } catch (err) {
      console.error(`Match options: ${cat.name} (${cat.id}) was not set to Reserved.`, err);
      failed.push(`set ${cat.name} to "${STATUS.RESERVED}"`);
    }
  }

  return { application: await getApplication(application.id), failed };
}

export function registerMatchOptionRoutes(app, { requireAuth }) {
  const onlyInDatabase = (req, res, next) =>
    isDatabaseBoard("applications") ? next() : res.status(409).json({ error: "Applications are still kept on Monday on this server." });
  const validIds = (req, res, next) =>
    /^\d+$/.test(req.params.id ?? "") && (req.params.optionId === undefined || /^\d+$/.test(req.params.optionId)) ? next() : res.status(400).json({ error: "Invalid application or option id." });

  app.get("/api/match-options", requireAuth, onlyInDatabase, (req, res) => send(res, allOptions(), "match options request"));
  app.get("/api/applications/:id/match-options", requireAuth, onlyInDatabase, validIds, (req, res) => send(res, optionsOf(req.params.id), "match options request"));
  app.post("/api/applications/:id/match-options", requireAuth, onlyInDatabase, validIds, (req, res) => send(res, addOption(req), "match options request"));
  app.delete("/api/applications/:id/match-options/:optionId", requireAuth, onlyInDatabase, validIds, (req, res) => send(res, releaseOption(req), "match options request"));
  app.post("/api/applications/:id/match-options/:optionId/choose", requireAuth, onlyInDatabase, validIds, (req, res) => send(res, chooseOption(req), "match options request"));
}
