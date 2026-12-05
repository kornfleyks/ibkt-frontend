import { ACTIVE_APPLICATIONS } from "../src/constants/boards/activeApplications.js";
import { ACTIVE_APPLICATIONS_STATUS_OPTIONS } from "../src/constants/statuses/activeApplicationsStatuses.js";
import { isAdminRole } from "../src/constants/roles.js";
import { query } from "./database/db.js";
import { isDatabaseBoard } from "./database/switches.js";
import { send, actorOf, InputError } from "./database/boardRecords.js";
import { getApplication, changeApplication, listApplications } from "./applications.js";
import { canAccessApplication } from "./applicationAccess.js";
import { listItemFiles } from "./itemFiles.js";
import { linksFor } from "./catFiles.js";
import { logActivity, getItemName } from "./activityLog.js";
import { latestAccepted } from "./aiReview/runsStore.js";

// Withdrawing an application, and the applicant's ID documents (client brief, 30 Nov 2026,
// section 3). docs/application-flow.md.
//
//   GET  /api/applications/withdrawals          { [applicationId]: { reason, by, at } }: all for Admins, only the applications a
//                                               Volunteer is the Case Owner of for them, for the
//                                               archived applications that were withdrawn
//   GET  /api/applications/briefs               Admins only: { [applicationId]: { text, at } }, the newest brief for Mia of each
//   POST /api/applications/:id/withdraw         { reason }: Admins and the Case Owner
//   GET  /api/applications/:id/id-documents     Admins only: [{ assetId, name, url, extension }]
//
// A withdrawn application is archived, which frees its cat (applyStageEffects in
// applications.js), and the reason is kept in application_withdrawals. Only an application that
// is not approved yet can be withdrawn: an approved adoption is cancelled by rejecting it.
//
// ID documents are for Admins and the Super Admin only. No other route returns the column (it is
// not one of the application's fields, the Monday proxy blanks it, and the AI reviews read text
// fields only), so a volunteer, a Case Owner or Ask Queenie never gets a link to one.

const STAGES = ACTIVE_APPLICATIONS_STATUS_OPTIONS.ADOPTION_STAGE;
const REASON_MAX_LENGTH = 1000;
const ID_COLUMN = { table: "applications", boardId: ACTIVE_APPLICATIONS.BOARD_ID, columnId: ACTIVE_APPLICATIONS.COLUMNS.AF_ID_DOCUMENTS };

// The withdrawals a user may see: every one for an Admin, else only those of applications they are the Case Owner of.
export async function withdrawalsFor(user) {
  const all = await listWithdrawals();

  if (isAdminRole(user.role)) return all;

  const owned = new Set((await listApplications()).filter((application) => String(application.caseOwnerId ?? "") === String(user.sub)).map((application) => String(application.id)));

  return Object.fromEntries(Object.entries(all).filter(([id]) => owned.has(id)));
}

export async function listWithdrawals() {
  const { rows } = await query("select monday_item_id, reason, by_name, created_at from application_withdrawals");

  return Object.fromEntries(rows.map((row) => [String(row.monday_item_id), { reason: row.reason, by: row.by_name, at: row.created_at }]));
}

// Archives the application with the reason. Answers the application as saved, or null for an
// unknown one.
export async function withdrawApplication(actor, id, reason) {
  const text = typeof reason === "string" ? reason.trim() : "";

  if (!text) throw new InputError("Say why the application is withdrawn.");
  if (text.length > REASON_MAX_LENGTH) throw new InputError(`The reason can be at most ${REASON_MAX_LENGTH} characters.`);

  const application = await getApplication(id);

  if (!application) return null;

  if (![STAGES.NEW_APPLICATION, STAGES.ACTIVE_APPLICATION].includes(application.adoptionStage)) {
    throw new InputError("Only a new or active application can be withdrawn.");
  }

  const saved = await changeApplication(actor, id, { adoptionStage: STAGES.ARCHIVED_APPLICATION });

  await query(
    `insert into application_withdrawals (monday_item_id, reason, by_id, by_name) values ($1, $2, $3, $4)
     on conflict (monday_item_id) do update set reason = excluded.reason, by_id = excluded.by_id, by_name = excluded.by_name, created_at = now()`,
    [Number(id), text, String(actor.id), actor.name],
  );

  const itemName = (await getItemName(id)) || `item ${id}`;

  logActivity({
    actorId: actor.id,
    actorName: actor.name,
    boardId: ACTIVE_APPLICATIONS.BOARD_ID,
    boardName: "Active Applications",
    itemId: id,
    itemName,
    actionType: "Updated",
    description: `${actor.name} withdrew the application of ${itemName}: ${text}`,
    fieldChanged: "Withdrawal",
    raw: { applicationId: id, reason: text },
  });

  return saved;
}

// The links of the application's ID documents. Monday gives each file a short-lived public link.
export async function idDocuments(id) {
  const files = await listItemFiles(ID_COLUMN, id);
  const links = await linksFor(files.map((file) => file.assetId));

  return files.map((file) => ({ assetId: file.assetId, name: file.name, url: links[file.assetId]?.url ?? null, extension: links[file.assetId]?.extension ?? file.extension ?? null }));
}

export function registerApplicationFlowRoutes(app, { requireAuth }) {
  const onlyInDatabase = (req, res, next) =>
    isDatabaseBoard("applications") ? next() : res.status(409).json({ error: "Applications are still kept on Monday on this server." });

  // Registered before /api/applications/:id (applications.js), which would take "withdrawals" as an id.
  app.get("/api/applications/withdrawals", requireAuth, onlyInDatabase, (req, res) => send(res, withdrawalsFor(req.user), "withdrawals request"));

  // The newest decision brief of each application (aiReview/, kind decision_brief), for the Ready for Mia list.
  app.get("/api/applications/briefs", requireAuth, onlyInDatabase, (req, res) => {
    if (!isAdminRole(req.user.role)) return res.status(403).json({ error: "Only Admins can see the briefs." });

    send(
      res,
      latestAccepted(ACTIVE_APPLICATIONS.BOARD_ID, "decision_brief").then((runs) =>
        Object.fromEntries(Object.entries(runs).map(([id, run]) => [id, { text: run.output?.decisionBrief ?? "", at: run.createdAt }])),
      ),
      "briefs request",
    );
  });

  app.post("/api/applications/:id/withdraw", requireAuth, onlyInDatabase, async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: "Invalid application id." });

    try {
      if (!(await canAccessApplication(req.user, req.params.id))) {
        return res.status(403).json({ error: "Only Admins and this application's Case Owner can withdraw it." });
      }
    } catch (err) {
      console.error("Withdraw access check failed:", err);
      return res.status(500).json({ error: "The withdraw request failed." });
    }

    send(res, withdrawApplication(actorOf(req), req.params.id, req.body?.reason), "withdraw request");
  });

  app.get("/api/applications/:id/id-documents", requireAuth, onlyInDatabase, (req, res) => {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: "Invalid application id." });
    if (!isAdminRole(req.user.role)) return res.status(403).json({ error: "Only Admins can see ID documents." });

    send(res, idDocuments(req.params.id), "ID documents request");
  });
}
