import { ACTIVE_APPLICATIONS } from "../../src/constants/boards/activeApplications.js";
import { requireApplicationAccess } from "../applicationAccess.js";
import { answer, HttpError } from "../httpAnswer.js";
import { logActivity, getItemName } from "../activityLog.js";
import { isDatabaseEnabled } from "../database/db.js";
import { actorOf, InputError } from "../database/boardRecords.js";
import { getHomeVisit, saveHomeVisit, clearHomeVisit } from "./store.js";

// The note that a home assessment was done in person (store.js). Admins and the application's Case Owner only, like the
// rest of the Screening tab.
//
//   GET  /api/applications/:id/home-visit     { visit: { visitedOn, note, updatedBy, updatedAt } | null }
//   POST /api/applications/:id/home-visit     { visitedOn: "YYYY-MM-DD", note? } saves it, { visitedOn: "" } removes it -> { visit }

const NOTE_MAX_LENGTH = 2000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function requireDatabase() {
  if (!isDatabaseEnabled()) throw new HttpError(503, "The home visit note needs the app's database, which isn't set up on this server.");
}

// The body, checked: { visitedOn, note } for a visit, or null to remove it.
export function cleanVisit(body) {
  const visitedOn = typeof body?.visitedOn === "string" ? body.visitedOn.trim() : "";

  if (!visitedOn) return null;
  if (!DATE_PATTERN.test(visitedOn) || Number.isNaN(Date.parse(`${visitedOn}T00:00:00Z`))) throw new InputError("The visit date must be a date (YYYY-MM-DD).");
  if (visitedOn > new Date().toISOString().slice(0, 10)) throw new InputError("The visit date cannot be in the future.");

  const note = typeof body?.note === "string" ? body.note.trim() : "";

  if (note.length > NOTE_MAX_LENGTH) throw new InputError(`The note is too long (at most ${NOTE_MAX_LENGTH} characters).`);

  return { visitedOn, note };
}

async function log(actor, applicationId, description) {
  const itemName = (await getItemName(applicationId)) || `item ${applicationId}`;

  logActivity({
    actorId: actor.id,
    actorName: actor.name,
    boardId: ACTIVE_APPLICATIONS.BOARD_ID,
    boardName: "Active Applications",
    itemId: applicationId,
    itemName,
    actionType: "Updated",
    description: `${actor.name} ${description} on ${itemName}`,
    fieldChanged: "Home visit",
  });
}

export function registerHomeVisitRoutes(app, { requireAuth }) {
  const allowed = requireApplicationAccess("home visit");
  const path = "/api/applications/:id/home-visit";

  app.get(path, requireAuth, allowed, (req, res) =>
    answer(
      res,
      (async () => {
        requireDatabase();

        return { visit: await getHomeVisit(req.params.id) };
      })(),
      "Home visit",
    ),
  );

  app.post(path, requireAuth, allowed, (req, res) =>
    answer(
      res,
      (async () => {
        requireDatabase();

        const visit = cleanVisit(req.body);
        const actor = actorOf(req);

        if (!visit) {
          if (await clearHomeVisit(req.params.id)) await log({ id: String(req.user.sub), name: actor.name }, req.params.id, "removed the home visit note");

          return { visit: null };
        }

        const saved = await saveHomeVisit({ applicationId: req.params.id, ...visit, by: { id: String(req.user.sub), name: actor.name } });

        await log({ id: String(req.user.sub), name: actor.name }, req.params.id, `recorded a home visit done in person on ${saved.visitedOn}`);

        return { visit: saved };
      })(),
      "Home visit",
    ),
  );
}
