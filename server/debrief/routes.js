import { ACTIVE_APPLICATIONS } from "../../src/constants/boards/activeApplications.js";
import { canAccessApplication, requireApplicationAccess } from "../applicationAccess.js";
import { answer, HttpError } from "../httpAnswer.js";
import { logActivity, getItemName } from "../activityLog.js";
import { isDatabaseEnabled } from "../database/db.js";
import { actorOf, InputError } from "../database/boardRecords.js";
import * as runs from "../aiReview/runsStore.js";
import { ASSESSMENT_FIELDS, saveAssessment } from "./store.js";
import { debriefView } from "./view.js";

// The debrief of an application (docs/debrief.md). Client answers of 10 Dec 2026: every Admin and Volunteer reads the whole
// debrief, section 5 included, because volunteers pick up each other's cases. Rescue Partners and Fosters never do: their
// roles are refused by requireAuth. Running the AI, accepting a draft and filling in section 5 stay with Admins and the
// application's Case Owner, like the other AI reviews.
//
//   GET  /api/applications/:id/debrief              { applicationId, name, overview, versions (newest first), assessment | null, canEdit }
//   POST /api/applications/:id/debrief/assessment   { observations, concerns, catSuitability, decision, rationale } -> { assessment }
//   GET  /api/debriefs                              [{ applicationId, name, updatedAt }]: applications with an accepted debrief

const BOARD_ID = ACTIVE_APPLICATIONS.BOARD_ID;
const FIELD_MAX_LENGTH = 5000;
const LIST_LIMIT = 200;

function requireDatabase() {
  if (!isDatabaseEnabled()) throw new HttpError(503, "The debrief needs the app's database, which isn't set up on this server.");
}

function idOf(req) {
  if (!/^\d+$/.test(req.params.id ?? "")) throw new InputError("Invalid application id.");

  return req.params.id;
}

// The five fields of section 5, checked: every one a string of bounded length (empty allowed).
export function cleanAssessment(body) {
  const values = {};

  for (const [key, label] of Object.entries(ASSESSMENT_FIELDS)) {
    const value = body?.[key] ?? "";

    if (typeof value !== "string") throw new InputError(`${label} must be text.`);
    if (value.length > FIELD_MAX_LENGTH) throw new InputError(`${label} is too long (at most ${FIELD_MAX_LENGTH} characters).`);

    values[key] = value.trim();
  }

  return values;
}

async function log(actor, applicationId, raw) {
  const itemName = (await getItemName(applicationId)) || `item ${applicationId}`;

  logActivity({
    actorId: actor.id,
    actorName: actor.name,
    boardId: BOARD_ID,
    boardName: "Active Applications",
    itemId: applicationId,
    itemName,
    actionType: "Updated",
    description: `${actor.name} updated section 5 of the debrief on ${itemName}`,
    fieldChanged: "Debrief assessment",
    raw,
  });
}

export function registerDebriefRoutes(app, { requireAuth }) {
  const allowed = requireApplicationAccess("debrief");

  app.get("/api/applications/:id/debrief", requireAuth, (req, res) =>
    answer(
      res,
      (async () => {
        requireDatabase();

        const view = await debriefView(idOf(req));

        if (!view) throw new HttpError(404, "Application not found.");

        return { ...view, canEdit: await canAccessApplication(req.user, view.applicationId) };
      })(),
      "Debrief",
    ),
  );

  app.post("/api/applications/:id/debrief/assessment", requireAuth, allowed, (req, res) =>
    answer(
      res,
      (async () => {
        requireDatabase();

        const values = cleanAssessment(req.body);
        const person = { id: String(req.user.sub), name: actorOf(req).name };
        const { before, after } = await saveAssessment({ applicationId: req.params.id, values, by: person });

        log(person, req.params.id, { before: before && Object.fromEntries(Object.keys(ASSESSMENT_FIELDS).map((key) => [key, before[key]])), after: values });

        return { assessment: after };
      })(),
      "Debrief",
    ),
  );

  app.get("/api/debriefs", requireAuth, (req, res) =>
    answer(
      res,
      (async () => {
        requireDatabase();

        const latest = await runs.latestAccepted(BOARD_ID, "debrief");
        const entries = Object.entries(latest)
          .sort((a, b) => b[1].createdAt.localeCompare(a[1].createdAt))
          .slice(0, LIST_LIMIT);

        return Promise.all(entries.map(async ([applicationId, { createdAt }]) => ({ applicationId, name: (await getItemName(applicationId)) || `Application ${applicationId}`, updatedAt: createdAt })));
      })(),
      "Debriefs",
    ),
  );
}
