import "dotenv/config";
import express from "express";
import cors from "cors";
import multer from "multer";

import { isMutation, clearCache } from "./mondayCache.js";
import { readOne, readMany } from "./mondayReads.js";
import {
  USERS_BOARD_ID,
  findUserByEmail,
  createUserAccount,
  setUserPasswordHash,
  recordPasswordChange,
  setUserLastLogin,
  hashPassword,
  comparePassword,
  signToken,
  requireAuth,
  requireAnyAuth,
  requireAdmin,
} from "./auth.js";
import {
  logActivity,
  resolveBoardName,
  resolveColumnLabel,
  describeColumnValue,
  getItemSnapshot,
  getItemName,
  flushActivityLog,
  registerActivityRoutes,
  CATS_BOARD_ID,
} from "./activityLog.js";
import { loadAppSettings, invalidateSettingsCache, registerSettingsRoutes } from "./appSettings.js";
import { checkLockout, recordFailedAttempt, clearAttempts } from "./loginLockout.js";
import { APP_SETTINGS } from "../src/constants/boards/appSettings.js";
import { USERS } from "../src/constants/boards/users.js";
import { registerMondayApiVersionRoutes, startMondayApiVersionChecks } from "./mondayApiVersionCheck.js";
import { registerCaseOwnerRoutes, CASE_OWNER_COLUMN_ID } from "./caseOwner.js";
import { registerAssignedVolunteerRoutes, ASSIGNED_VOLUNTEER_COLUMN_ID } from "./assignedVolunteer.js";
import { initAccountState, applyAccountChange, TRACKED_COLUMNS, NAME_COLUMNS } from "./accountState.js";
import { passwordStampOf } from "./passwordStamp.js";
import { registerUserAdminRoutes } from "./userAdmin.js";
import { registerWebhookRoutes } from "./webhooks.js";
import { registerJotformRoutes } from "./jotform/routes.js";
import { registerWixRescuerFormRoutes } from "./wixRescuerForm/routes.js";
import { registerRescuerAgreementRoutes } from "./rescuerAgreement/routes.js";
import { processWaitingSubmissions } from "./jotform/receive.js";
import { registerSessionEventRoutes } from "./sessionEvents.js";
import { registerNotificationRoutes, notifyFromTaskMutation, NOTIFICATIONS_BOARD_ID } from "./notifications.js";
import { registerCommunicationRoutes, communicationBoardOfItem } from "./communications.js";
import { registerTaskRoutes } from "./tasks.js";
import { registerAccountRoutes } from "./account.js";
import { registerPasswordResetRoutes } from "./passwordReset/routes.js";
import { registerRescuerOnboardingRoutes } from "./rescuerOnboarding/routes.js";
import { registerRescuerPortalRoutes } from "./rescuerPortal/routes.js";
import { registerCatShareLinkRoutes } from "./catShareLinks/routes.js";
import { registerCatFormRoutes } from "./catForm/routes.js";
import { startCatFormChase } from "./catForm/chase.js";
import { startPartnerDigest } from "./partnerDigest/run.js";
import { startApplicantChase } from "./applicantFlow/chase.js";
import { startGoingHomeReminders } from "./goingHome/reminders.js";
import { registerGoingHomeRoutes } from "./goingHome/routes.js";
import { registerFlightRoutes } from "./flights/routes.js";
import { startFlightReminders } from "./flights/reminders.js";
import { registerAdoptionContractRoutes } from "./contracts/routes.js";
import { startPaymentReminders } from "./contracts/paymentReminders.js";
import { registerApplicantStaffRoutes } from "./applicantFlow/staffRoutes.js";
import { registerApplicantPublicRoutes } from "./applicantFlow/publicRoutes.js";
import { registerCheckInRoutes } from "./checkIns/routes.js";
import { registerCatFileRoutes } from "./catFiles.js";
import { startCheckInSchedule } from "./checkIns/schedule.js";
import { registerFosterOnboardingRoutes } from "./fosterOnboarding/routes.js";
import { registerFosterPortalRoutes } from "./fosterPortal/routes.js";
import { registerFosterReviewRoutes } from "./fosterPortal/review.js";
import { registerPublicFormRoutes } from "./publicForms/routes.js";
import { registerCatUpdateRoutes } from "./catUpdates/routes.js";
import { startPostAdoptionReminders } from "./postAdoption/reminders.js";
import { requestLimiter } from "./requestLimiter.js";
import { sendRegistrationPendingEmail } from "./mail/accountEmails.js";
import { registerMailgunWebhookRoutes } from "./mail/webhookRoutes.js";
import { mondayHeaders } from "./mondayApiVersion.js";
import { mondayFetch, mondayRetryAfterSeconds } from "./mondayRateLimit.js";
import { getMondayUsage } from "./mondayUsage.js";
import { syncMondayUsageFromMonday } from "./mondayUsageSync.js";
import { registerHealthRoutes, startKeepAlive } from "./serverHealth.js";
import { registerDatabaseHealthRoutes } from "./database/databaseHealth.js";
import { registerAiUsageRoutes } from "./aiUsage/routes.js";
import { registerAdvertRoutes } from "./adverts/routes.js";
import { registerAssistantRoutes } from "./assistant/routes.js";
import { registerTableRowsRoutes } from "./database/tableRows.js";
import { registerDataRoutes } from "./database/dataRoutes.js";
import { registerSyncRoutes } from "./database/syncRoutes.js";
import { startSyncSchedule } from "./database/sync.js";
import { MONDAY_USAGE_HEADER, MONDAY_BLOCKED_HEADER, DATABASE_USAGE_HEADER } from "../src/constants/mondayApiUsage.js";
import { ACTIVE_APPLICATIONS } from "../src/constants/boards/activeApplications.js";
import { isAdminRole, portalOfRole, isStaffRole, PORTAL_NAMES } from "../src/constants/roles.js";
import { proxyRefusal, stripSensitive } from "./mondayProxyGuard.js";
import { isDatabaseEnabled, getQueryCount } from "./database/db.js";
import { isDatabaseBoardId, databaseBoards } from "./database/switches.js";
import { refreshFileCopy } from "./database/fileCopies.js";
import { MIRRORED_BOARDS } from "./database/mondaySchema.js";
import { registerCatRoutes } from "./cats.js";
import { registerCatAccess } from "./catAccess.js";
import { registerPeopleRoutes } from "./people.js";
import { registerApplicationRoutes } from "./applications.js";
import { registerMatchOptionRoutes } from "./matchOptions/routes.js";
import { registerApplicationFlowRoutes } from "./applicationFlow.js";
import { registerPreAdoptionRoutes } from "./preAdoption/routes.js";
import { registerContractRoutes, CONTRACT_FILE_COLUMN_ID } from "./contracts.js";
import { registerPostAdoptionRoutes } from "./postAdoption/routes.js";
import { registerTravelRoutes } from "./travel/routes.js";
import { PHOTOS_COLUMN_ID as POST_ADOPTION_PHOTOS_COLUMN_ID } from "./postAdoption/fields.js";
import { registerScreeningRoutes, TRANSCRIPT_COLUMNS, VIDEO_COLUMN_ID } from "./screening/routes.js";
import { registerAiReviewRoutes } from "./aiReview/routes.js";
import { registerApplicationFlagRoutes } from "./applicationFlags/routes.js";
import { registerHomeVisitRoutes } from "./homeVisit/routes.js";
import { registerDebriefRoutes } from "./debrief/routes.js";
import { registerAdoptionFormRoutes } from "./adoptionForm/routes.js";
import { registerReferenceCheckRoutes } from "./referenceChecks/routes.js";
import { registerReviewItemRoutes } from "./reviewItems/routes.js";
import { startJotformChecks } from "./jotform/poll.js";
import { startWixRescuerPull } from "./wixRescuerForm/pull.js";
import { addFileToColumn } from "./mondayFiles.js";
import { registerReadOnlyBoardRoutes } from "./readOnlyBoards.js";
import { registerUserRoutes } from "./users.js";

const PORT = process.env.PORT || 4000;
const MONDAY_API_URL = process.env.MONDAY_API_URL;
const MONDAY_API_TOKEN = process.env.MONDAY_API_TOKEN;
const REGISTRATION_INVITE_CODE = process.env.REGISTRATION_INVITE_CODE;
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

if (!MONDAY_API_URL || !MONDAY_API_TOKEN) {
  throw new Error(
    "MONDAY_API_URL and MONDAY_API_TOKEN must be set in server/.env (see server/.env.example).",
  );
}

if (!REGISTRATION_INVITE_CODE) {
  throw new Error(
    "REGISTRATION_INVITE_CODE must be set in server/.env (see server/.env.example).",
  );
}

const ITEM_ID_PATTERN = /^\d+$/;

// File columns only their own routes may change (contracts.js,
// postAdoption/routes.js, screening/routes.js): /api/upload and /api/monday
// refuse them.
const PROTECTED_FILE_COLUMNS = [
  { columnId: CONTRACT_FILE_COLUMN_ID, error: "Contract files can only be changed from the application's Contracts tab." },
  { columnId: POST_ADOPTION_PHOTOS_COLUMN_ID, error: "Post-adoption photos can only be changed from the application's Post Adoption tab." },
  { columnId: TRANSCRIPT_COLUMNS[1], error: "Call transcripts can only be changed from the application's Screening tab." },
  { columnId: TRANSCRIPT_COLUMNS[2], error: "Call transcripts can only be changed from the application's Screening tab." },
  { columnId: VIDEO_COLUMN_ID, error: "The home video can only be changed from the application's Screening tab." },
  ...(ACTIVE_APPLICATIONS.COLUMNS.ADDITIONAL_CALL_TRANSCRIPTS
    ? [{ columnId: ACTIVE_APPLICATIONS.COLUMNS.ADDITIONAL_CALL_TRANSCRIPTS, error: "Call transcripts can only be changed from the application's Screening tab." }]
    : []),
  { columnId: ACTIVE_APPLICATIONS.COLUMNS.AF_ID_DOCUMENTS, error: "ID documents come only from the applicant's Adoption Form (Jotform)." },
];

const COLUMN_ID_PATTERN = /^[a-zA-Z0-9_]+$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ACTIVE_ACCOUNT_STATUSES = new Set(["Active"]);

// The whole app's mutations funnel through exactly these 4 shapes (verified
// against every services/*.js file) - matching on the mutation name in the
// query text is reliable here without needing real GraphQL parsing.
const MUTATION_KIND_PATTERNS = {
  createItem: /create_item\s*\(/,
  changeColumnValue: /change_column_value\s*\(/,
  updateAssets: /update_assets_on_item\s*\(/,
  createUpdate: /create_update\s*\(/,
};

// Decodes a just-succeeded /api/monday mutation into a human-readable
// Activity Log entry. Always fire-and-forget (never awaited by the
// caller) - logActivity swallows its own errors, so this never risks the
// real request it's attached to.
function logMutationActivity({ query, variables, result, req, priorSnapshot }) {
  const actorId = req.user.sub;
  const actorName = `${req.user.firstName} ${req.user.lastName}`.trim();

  if (MUTATION_KIND_PATTERNS.createItem.test(query) && variables?.boardId && variables?.itemName) {
    const boardName = resolveBoardName(variables.boardId);
    const createdId = result.data?.create_item?.id ?? "";

    logActivity({
      actorId,
      actorName,
      boardId: variables.boardId,
      boardName,
      itemId: createdId,
      itemName: variables.itemName,
      actionType: "Created",
      description: `${actorName} created "${variables.itemName}" on ${boardName}`,
      raw: variables,
    });
    return;
  }

  if (
    MUTATION_KIND_PATTERNS.changeColumnValue.test(query) &&
    variables?.boardId &&
    variables?.itemId &&
    variables?.columnId
  ) {
    const boardName = resolveBoardName(variables.boardId);
    const fieldChanged = resolveColumnLabel(variables.boardId, variables.columnId);
    const newValueText = describeColumnValue(variables.value);
    const oldValueText = priorSnapshot?.columnText || "(empty)";
    const itemName = priorSnapshot?.itemName || `item ${variables.itemId}`;

    logActivity({
      actorId,
      actorName,
      boardId: variables.boardId,
      boardName,
      itemId: variables.itemId,
      itemName,
      actionType: "Updated",
      description: `${actorName} changed ${fieldChanged} from "${oldValueText}" to "${newValueText}" on ${itemName}`,
      fieldChanged,
      oldValue: oldValueText,
      newValue: newValueText,
      raw: variables,
    });
    return;
  }

  if (
    MUTATION_KIND_PATTERNS.updateAssets.test(query) &&
    variables?.boardId &&
    variables?.itemId &&
    variables?.columnId
  ) {
    const boardName = resolveBoardName(variables.boardId);
    const fieldChanged = resolveColumnLabel(variables.boardId, variables.columnId);

    getItemName(variables.itemId).then((itemName) => {
      const resolvedName = itemName || `item ${variables.itemId}`;

      logActivity({
        actorId,
        actorName,
        boardId: variables.boardId,
        boardName,
        itemId: variables.itemId,
        itemName: resolvedName,
        actionType: "Updated",
        description: `${actorName} updated ${fieldChanged} files on ${resolvedName}`,
        fieldChanged,
        raw: variables,
      });
    });
    return;
  }

  // create_update doesn't send a board_id at all, so the item's board is
  // looked up. (Communications posts go through /api/communications now;
  // this only covers a create_update sent straight to the proxy.)
  if (MUTATION_KIND_PATTERNS.createUpdate.test(query) && variables?.itemId) {
    Promise.all([
      getItemName(variables.itemId),
      communicationBoardOfItem(variables.itemId).catch((err) => {
        console.error("Activity log: couldn't find the item's board.", err.message);
        return null;
      }),
    ]).then(([itemName, boardId]) => {
      const resolvedName = itemName || `item ${variables.itemId}`;

      logActivity({
        actorId,
        actorName,
        boardId: boardId ?? "",
        boardName: resolveBoardName(boardId),
        itemId: variables.itemId,
        itemName: resolvedName,
        actionType: "Commented",
        description: `${actorName} added a comment on ${resolvedName}`,
        raw: variables,
      });
    });
  }
}

// Whether a Monday request names a board kept in the database (best-effort
// like the other board guards: it catches any request naming the board id).
function namesDatabaseBoard(query, variables) {
  const text = `${query} ${JSON.stringify(variables ?? {})}`;

  return databaseBoards().some((table) => {
    const boardId = MIRRORED_BOARDS.find((board) => board.table === table)?.boardId;

    return boardId && text.includes(boardId);
  });
}

// Monday refused because of its rate limit: pass on a readable message and
// when to retry, instead of a generic failure. True when handled.
function sendRateLimited(res, err) {
  if (!err?.rateLimited) {
    return false;
  }

  res.set("Retry-After", String(err.retryAfterSeconds));
  res.status(429).json({ error: err.message, retryAfterSeconds: err.retryAfterSeconds });

  return true;
}

const app = express();

// Behind Render's proxy: lets req.ip be the caller's address (the public
// rescuer application form limits applications per address).
app.set("trust proxy", 1);

// X-User-Role is set by requireAuth so the app can pick up a role change live.
app.use(cors({ origin: ALLOWED_ORIGINS, exposedHeaders: ["X-User-Role", MONDAY_USAGE_HEADER, MONDAY_BLOCKED_HEADER, DATABASE_USAGE_HEADER] }));
// 2 MB: a pasted call transcript (Screening tab) can pass the 100 KB default.
// The routes that need no sign-in, each with its own limit per address in 10
// minutes (changing requests only). Before the body is read, so a refused request
// costs nothing to parse. Not covered: the webhooks, which are signed or secret.
app.use("/api/public", requestLimiter({ windowMs: 10 * 60 * 1000, max: 60 }));
app.use("/api/login", requestLimiter({ windowMs: 10 * 60 * 1000, max: 30 }));
app.use("/api/register", requestLimiter({ windowMs: 10 * 60 * 1000, max: 10 }));
app.use("/api/password-reset", requestLimiter({ windowMs: 10 * 60 * 1000, max: 10 }));
// A body that is not fully received within 5 minutes ends the request, for every route but the home video upload. The
// server allows 15 minutes (server.requestTimeout below) so a large video can arrive over a slow connection, and this
// brings the other routes back to the 5 minutes the Node default gave them: a JSON body is read before the limits of a
// route run, so a slow sender would otherwise hold a connection for 15 minutes.
app.use((req, res, next) => {
  if (req.method === "POST" && req.path.startsWith("/api/public/home-video/")) return next();

  // Only requests that carry a body: a GET has none, and the live event stream (sessionEvents.js) is a GET that stays open.
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) return next();

  const timer = setTimeout(() => req.destroy(), 5 * 60 * 1000);

  timer.unref();
  req.once("end", () => clearTimeout(timer));
  res.once("close", () => clearTimeout(timer));
  next();
});

app.use(express.json({ limit: "2mb" }));

// Admins get today's Monday call count on every JSON response (for the
// development usage counter in the sidebar). Read at send time, so it
// includes the calls this request just made; req.user is set by
// requireAuth before the handler responds.
app.use((req, res, next) => {
  const json = res.json.bind(res);

  res.json = (body) => {
    if (isAdminRole(req.user?.role)) {
      const { count, limit } = getMondayUsage();
      const blockedFor = mondayRetryAfterSeconds();

      res.set(MONDAY_USAGE_HEADER, `${count}/${limit}`);

      if (blockedFor > 0) {
        res.set(MONDAY_BLOCKED_HEADER, String(blockedFor));
      }

      if (isDatabaseEnabled()) {
        res.set(DATABASE_USAGE_HEADER, String(getQueryCount()));
      }
    }

    return json(body);
  };

  next();
});

app.post("/api/login", async (req, res) => {
  const { email, password, portal } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required." });
  }

  const lockedMinutesRemaining = await checkLockout(email);

  if (lockedMinutesRemaining !== null) {
    return res.status(429).json({
      error: `Too many failed login attempts. Try again in ${lockedMinutesRemaining} minute(s).`,
    });
  }

  try {
    const user = await findUserByEmail(email);

    // Same generic error for "no such user" and "wrong password" - being
    // specific here just tells an attacker which emails are registered.
    if (!user || !user.passwordHash) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const passwordMatches = await comparePassword(password, user.passwordHash);

    if (!passwordMatches) {
      await recordFailedAttempt(email);
      return res.status(401).json({ error: "Invalid email or password." });
    }

    if (!ACTIVE_ACCOUNT_STATUSES.has(user.accountStatus)) {
      return res.status(403).json({ error: "This account is not active yet." });
    }

    // Each audience has its own sign-in page (the rescuer portal, the foster
    // portal and the staff app). Checked only after the password was right, so
    // it never tells a stranger which emails exist. `portal` is the name a
    // portal's page sends (src/constants/roles.js PORTALS); the staff page
    // sends none.
    const userPortal = portalOfRole(user.role)?.name ?? null;
    // A name that is not a portal's (or none) is the staff page.
    const requestedPortal = PORTAL_NAMES.includes(portal) ? portal : null;

    if (userPortal !== requestedPortal) {
      const doorOf = (name) => `${name[0].toUpperCase()}${name.slice(1)}s sign in on the ${name} sign-in page.`;

      return res.status(403).json({
        error: requestedPortal
          ? `This sign-in page is for ${requestedPortal}s. ${userPortal ? doorOf(userPortal) : "Staff sign in on the main sign-in page."}`
          : doorOf(userPortal),
      });
    }

    // Only staff roles use the staff app; any other role has no
    // portal yet (docs/role-lockdown.md), so there is nothing for them to sign
    // in to. The portal roles were handled above.
    if (!requestedPortal && !isStaffRole(user.role)) {
      return res.status(403).json({ error: "This account type can't sign in to the app yet. Contact IBKT if you think this is a mistake." });
    }

    clearAttempts(email);

    // The hash was just read from the store, so it's the current one: keeps
    // the in-memory password stamp in step even if the password was changed
    // outside this server (e.g. edited on Monday), so this new session isn't
    // refused as "password changed".
    applyAccountChange(user.id, { passwordStamp: passwordStampOf(user.passwordHash) });

    // Fire-and-forget: a failed Last Login write must never block a login.
    setUserLastLogin(user.id).catch((err) => console.error("Failed to record last login:", err.message));

    const token = await signToken(user);
    const fullName = `${user.firstName} ${user.lastName}`.trim();

    logActivity({
      actorId: user.id,
      actorName: fullName,
      boardId: USERS_BOARD_ID,
      boardName: "Users",
      itemId: user.id,
      itemName: fullName,
      actionType: "Login",
      description: `${fullName} logged in`,
    });

    res.json({
      token,
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
      },
      // Sent with the login so the app doesn't spend a Monday call on them.
      preferences: user.preferences,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Login failed." });
  }
});

app.post("/api/register", async (req, res) => {
  const { firstName, lastName, email, password, inviteCode } = req.body;

  if (!firstName || !lastName || !email || !password || !inviteCode) {
    return res.status(400).json({ error: "All fields are required." });
  }

  if (!EMAIL_PATTERN.test(email)) {
    return res.status(400).json({ error: "Enter a valid email address." });
  }

  if (password.length < 8) {
    return res.status(400).json({ error: "Password must be at least 8 characters." });
  }

  if (inviteCode !== REGISTRATION_INVITE_CODE) {
    return res.status(403).json({ error: "Invalid invite code." });
  }

  try {
    const existing = await findUserByEmail(email);

    if (existing) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    const passwordHash = await hashPassword(password);

    const newUserId = await createUserAccount({ firstName, lastName, email, passwordHash });
    const fullName = `${firstName} ${lastName}`.trim();

    logActivity({
      actorId: newUserId,
      actorName: fullName,
      boardId: USERS_BOARD_ID,
      boardName: "Users",
      itemId: newUserId,
      itemName: fullName,
      actionType: "Register",
      description: `${fullName} registered a new account (pending approval)`,
    });

    sendRegistrationPendingEmail({ userId: newUserId, email, firstName, lastName });

    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Registration failed." });
  }
});

// Sessions are stateless JWTs - there's no server-side state to invalidate
// here. This endpoint exists purely so a logout produces an Activity Log
// entry, the same way a login does.
app.post("/api/logout", requireAnyAuth, (req, res) => {
  const actorName = `${req.user.firstName} ${req.user.lastName}`.trim();

  logActivity({
    actorId: req.user.sub,
    actorName,
    boardId: USERS_BOARD_ID,
    boardName: "Users",
    itemId: req.user.sub,
    itemName: actorName,
    actionType: "Logout",
    description: `${actorName} logged out`,
  });

  res.json({ ok: true });
});

// Password hashing has to happen here, never in the browser - this is the
// only way an Admin can set/reset someone's password.
app.post("/api/admin/users/:id/password", requireAuth, requireAdmin, async (req, res) => {
  const { id } = req.params;
  const { newPassword } = req.body;

  if (!ITEM_ID_PATTERN.test(id)) {
    return res.status(400).json({ error: "Invalid user id." });
  }

  if (!newPassword || newPassword.length < 8) {
    return res.status(400).json({ error: "Password must be at least 8 characters." });
  }

  try {
    const passwordHash = await hashPassword(newPassword);

    await setUserPasswordHash(id, passwordHash);
    // Signs the user out everywhere, including an Admin setting their own.
    recordPasswordChange(id, passwordHash);

    const targetName = await getItemName(id);
    const actorName = `${req.user.firstName} ${req.user.lastName}`.trim();

    logActivity({
      actorId: req.user.sub,
      actorName,
      boardId: USERS_BOARD_ID,
      boardName: "Users",
      itemId: id,
      itemName: targetName,
      actionType: "Password Reset",
      description: `${actorName} reset the password for ${targetName || `user ${id}`}`,
    });

    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to set password." });
  }
});

registerCaseOwnerRoutes(app, { requireAuth });
registerUserAdminRoutes(app, { requireAuth, requireAdmin });
registerWebhookRoutes(app);
registerMailgunWebhookRoutes(app);
registerJotformRoutes(app);
registerWixRescuerFormRoutes(app, { requireAuth, requireAdmin });
registerRescuerAgreementRoutes(app, { requireAuth, requireAdmin });
registerSessionEventRoutes(app, { requireAnyAuth });
registerNotificationRoutes(app, { requireAuth });
registerSettingsRoutes(app, { requireAuth, requireAdmin });
registerActivityRoutes(app, { requireAuth });
registerTaskRoutes(app, { requireAuth });
registerCatAccess(app, { requireAuth });
registerPeopleRoutes(app, { requireAuth, requireAdmin });
registerCatRoutes(app, { requireAuth });
registerAdvertRoutes(app, { requireAuth, requireAdmin, requireAnyAuth });
registerAssistantRoutes(app, { requireAuth });
// The flow routes first: /api/applications/withdrawals must not be taken as an application id.
registerApplicationFlowRoutes(app, { requireAuth });
registerApplicantStaffRoutes(app, { requireAuth });
registerApplicationRoutes(app, { requireAuth });
registerMatchOptionRoutes(app, { requireAuth });
registerPreAdoptionRoutes(app, { requireAuth });
registerContractRoutes(app, { requireAuth });
registerPostAdoptionRoutes(app, { requireAuth });
registerTravelRoutes(app, { requireAuth });
registerScreeningRoutes(app, { requireAuth });
registerAiReviewRoutes(app, { requireAuth });
registerApplicationFlagRoutes(app, { requireAuth });
registerHomeVisitRoutes(app, { requireAuth });
registerDebriefRoutes(app, { requireAuth });
registerAdoptionFormRoutes(app, { requireAuth });
registerReferenceCheckRoutes(app, { requireAuth });
registerReviewItemRoutes(app, { requireAuth, requireAdmin });
registerAssignedVolunteerRoutes(app, { requireAuth });
registerReadOnlyBoardRoutes(app, { requireAuth });
registerUserRoutes(app, { requireAuth, requireAdmin });
registerCommunicationRoutes(app, { requireAuth });
registerAccountRoutes(app, { requireAuth });
registerPasswordResetRoutes(app);
registerRescuerOnboardingRoutes(app, { requireAuth, requireAdmin });
registerFosterOnboardingRoutes(app, { requireAuth, requireAdmin });
registerRescuerPortalRoutes(app, { requireAnyAuth });
registerCatShareLinkRoutes(app, { requireAnyAuth });
registerCatFormRoutes(app, { requireAnyAuth });
registerCheckInRoutes(app, { requireAuth, requireAdmin, requireAnyAuth });
registerCatFileRoutes(app, { requireAuth, requireAnyAuth });
registerFosterPortalRoutes(app, { requireAnyAuth });
registerFosterReviewRoutes(app, { requireAuth });
registerPublicFormRoutes(app);
registerApplicantPublicRoutes(app);
registerGoingHomeRoutes(app, { requireAuth, requireAnyAuth });
registerFlightRoutes(app, { requireAuth, requireAdmin, requireAnyAuth });
registerAdoptionContractRoutes(app, { requireAuth });
registerCatUpdateRoutes(app, { requireAuth });
registerMondayApiVersionRoutes(app, { requireAuth, requireAdmin });
registerHealthRoutes(app, { requireAuth, requireAdmin });
registerDatabaseHealthRoutes(app, { requireAuth, requireAdmin });
registerAiUsageRoutes(app, { requireAuth, requireAdmin });
registerTableRowsRoutes(app, { requireAuth, requireAdmin });
registerDataRoutes(app, { requireAuth, requireAdmin });
registerSyncRoutes(app, { requireAuth, requireAdmin });

// The frontend never talks to Monday directly: it has no way to hold an API
// token without shipping it in the public JS bundle. Every Monday GraphQL
// call is proxied through here instead, so the token only ever lives on
// this server.
app.post("/api/monday", requireAuth, async (req, res) => {
  const { query, variables, cacheTtlMs } = req.body;

  if (!query) {
    return res.status(400).json({ error: "query is required." });
  }

  const mutation = isMutation(query);

  // Notifications are personal - they're only served, per user, by
  // /api/notifications. Best-effort like the other board guards: it catches
  // any request naming the board, not a read of a notification item by id.
  if (query.includes(NOTIFICATIONS_BOARD_ID) || JSON.stringify(variables ?? {}).includes(NOTIFICATIONS_BOARD_ID)) {
    return res.status(403).json({ error: "Notifications are only available through /api/notifications." });
  }

  // The generic proxy above stays board-agnostic like the rest of this
  // app's architecture, but a mutation against the Users board can change
  // someone's role or account status - that one case needs a real
  // server-side check, not just a client-side Admin-only page.
  if (mutation && variables?.boardId === USERS_BOARD_ID && !isAdminRole(req.user.role)) {
    return res.status(403).json({ error: "Only Admins can modify user accounts." });
  }

  // App Settings change through POST /api/admin/settings (Admins only).
  if (mutation && String(variables?.boardId) === APP_SETTINGS.BOARD_ID && !isAdminRole(req.user.role)) {
    return res.status(403).json({ error: "Only Admins can change App Settings." });
  }

  // A board kept in the database (DATABASE_BOARDS) is read and changed only
  // through its own endpoints: a write straight to Monday would be
  // overwritten by the nightly sync, and a read would cost a Monday call
  // (and, for Users, could reach columns the endpoints never return). File
  // changes are the exception - files stay on Monday - and the database's
  // copy of the column is refreshed after them.
  const isFileChange = mutation && MUTATION_KIND_PATTERNS.updateAssets.test(query);

  if (namesDatabaseBoard(query, variables) && !isFileChange) {
    return res.status(409).json({ error: "This board is kept in the database now; reload the page to use the new version." });
  }

  // ... nor through one of its items' ids or links, and never the password /
  // token columns (mondayProxyGuard.js).
  const refusal = await proxyRefusal({ query, variables, isFileChange });

  if (refusal) {
    return res.status(refusal.status).json({ error: refusal.error });
  }

  // Case Owner assignment rules (who may assign, who may be picked) live in
  // POST /api/applications/:id/case-owner. Any mutation mentioning the
  // column - in the query text or the variables - is refused here, so
  // those rules can't be skipped with a hand-written request.
  if (
    mutation &&
    (query.includes(CASE_OWNER_COLUMN_ID) || JSON.stringify(variables ?? {}).includes(CASE_OWNER_COLUMN_ID))
  ) {
    return res.status(403).json({ error: "Case Owner can only be changed through the case owner endpoint." });
  }

  // Same for Assigned Volunteer (assignedVolunteer.js).
  if (
    mutation &&
    (query.includes(ASSIGNED_VOLUNTEER_COLUMN_ID) || JSON.stringify(variables ?? {}).includes(ASSIGNED_VOLUNTEER_COLUMN_ID))
  ) {
    return res.status(403).json({ error: "Assigned Volunteer can only be changed through the assigned volunteer endpoint." });
  }

  // Protected file columns go through their own routes (access check,
  // uploader details).
  const protectedFileColumn = PROTECTED_FILE_COLUMNS.find(
    ({ columnId }) => query.includes(columnId) || JSON.stringify(variables ?? {}).includes(columnId),
  );

  if (mutation && protectedFileColumn) {
    return res.status(403).json({ error: protectedFileColumn.error });
  }

  // Account Status goes through POST /api/admin/users/:id/status, which
  // hands over open work on Suspend/Archive and keeps the live account
  // state in step - a direct write here would skip both.
  const accountStatusColumn = Object.keys(TRACKED_COLUMNS).find((columnId) => TRACKED_COLUMNS[columnId] === "accountStatus");

  if (
    mutation &&
    (query.includes(accountStatusColumn) || JSON.stringify(variables ?? {}).includes(accountStatusColumn))
  ) {
    return res.status(403).json({ error: "Account status can only be changed through the user status endpoint." });
  }

  // Reads: cache, then joining an identical read already in flight, then
  // Monday (see mondayReads.js).
  if (!mutation) {
    try {
      return res.json({ data: stripSensitive(await readOne({ query, variables, cacheTtlMs })) });
    } catch (err) {
      if (sendRateLimited(res, err)) {
        return;
      }

      console.error(err);
      return res.status(err.status ?? 500).json({ error: err.status ? err.message : "Request to Monday failed." });
    }
  }

  // change_column_value only ever carries the *new* value - reading the
  // item's current value here, before the mutation runs, is the only way
  // the activity log can later show what a field changed *from*.
  const isChangeColumnValue = mutation && MUTATION_KIND_PATTERNS.changeColumnValue.test(query);
  const priorSnapshot =
    isChangeColumnValue && variables?.itemId && variables?.columnId
      ? await getItemSnapshot(variables.itemId, variables.columnId, variables.boardId)
      : null;

  try {
    const response = await mondayFetch(MONDAY_API_URL, {
      method: "POST",
      headers: mondayHeaders(),
      body: JSON.stringify({ query, variables }),
    });

    const result = await response.json();

    if (result.errors) {
      console.error(result.errors);
      return res.status(502).json({ error: result.errors[0].message });
    }

    if (mutation) {
      // Drops cached reads of the changed board and every board linked to it
      // (e.g. matching a cat updates both cats and applications). A mutation
      // that names no board (e.g. create_update) drops everything.
      clearCache(variables?.boardId ? [variables.boardId] : undefined);

      // A file removed on a board kept in the database: refresh its copy
      // before answering, so the page's next read shows it gone.
      if (isFileChange && variables?.itemId && variables?.columnId && isDatabaseBoardId(variables?.boardId)) {
        await refreshFileCopy(variables.itemId, variables.columnId);
      }

      // App Settings changed through the app (e.g. a new Monday API version)
      // apply on the next request instead of after the settings refresh.
      if (String(variables?.boardId) === APP_SETTINGS.BOARD_ID) {
        invalidateSettingsCache();
      }

      // A role change made through the Users page applies to that user's
      // very next request (requireAuth reads the live account state).
      if (
        isChangeColumnValue &&
        variables?.boardId === USERS_BOARD_ID &&
        TRACKED_COLUMNS[variables?.columnId] === "role"
      ) {
        try {
          applyAccountChange(variables.itemId, { role: JSON.parse(variables.value)?.label ?? "" });
        } catch {
          // Unparseable value - the state is re-read at the next restart.
        }
      }

      // A rename through the Users page keeps the in-memory name (used for
      // @mentions and notification recipients) current.
      if (isChangeColumnValue && variables?.boardId === USERS_BOARD_ID && NAME_COLUMNS[variables?.columnId]) {
        try {
          applyAccountChange(variables.itemId, { [NAME_COLUMNS[variables.columnId]]: JSON.parse(variables.value) ?? "" });
        } catch {
          // Unparseable value - the state is re-read at the next restart.
        }
      }

      // Same for an email change through the Users page (profile cards).
      if (isChangeColumnValue && variables?.boardId === USERS_BOARD_ID && variables?.columnId === USERS.COLUMNS.EMAIL) {
        try {
          applyAccountChange(variables.itemId, { email: JSON.parse(variables.value)?.email ?? "" });
        } catch {
          // Unparseable value - the state is re-read at the next restart.
        }
      }

      logMutationActivity({ query, variables, result, req, priorSnapshot });

      const mutationKind = MUTATION_KIND_PATTERNS.createItem.test(query)
        ? "createItem"
        : isChangeColumnValue
          ? "changeColumnValue"
          : null;

      if (mutationKind) {
        notifyFromTaskMutation({
          kind: mutationKind,
          variables,
          result,
          actor: { id: req.user.sub, name: `${req.user.firstName} ${req.user.lastName}`.trim() },
          priorSnapshot,
        });
      }
    }

    res.json({ data: stripSensitive(result.data) });
  } catch (err) {
    if (sendRateLimited(res, err)) {
      return;
    }

    console.error(err);
    res.status(500).json({ error: "Request to Monday failed." });
  }
});

const MAX_BATCH_READS = 25;

// Several reads in one call - the app groups the reads it makes together
// (e.g. everything a page loads) so they reach Monday as one request.
// Body: { requests: [{ query, variables, cacheTtlMs }] }, reads only.
// Responds { results: [{ data } | { error, status }] } in the same order.
app.post("/api/monday/batch", requireAuth, async (req, res) => {
  const requests = req.body?.requests;

  if (!Array.isArray(requests) || requests.length === 0 || requests.length > MAX_BATCH_READS) {
    return res.status(400).json({ error: `requests must be an array of 1-${MAX_BATCH_READS} reads.` });
  }

  const results = new Array(requests.length);
  const reads = [];

  // Same refusals as /api/monday (mondayProxyGuard.js), checked first.
  const refusals = await Promise.all(
    requests.map((request) => (typeof request?.query === "string" && request.query ? proxyRefusal({ query: request.query, variables: request.variables, isFileChange: false }) : null)),
  );

  requests.forEach((request, index) => {
    const { query, variables, cacheTtlMs } = request ?? {};

    if (typeof query !== "string" || !query) {
      results[index] = { error: "query is required.", status: 400 };
    } else if (isMutation(query)) {
      results[index] = { error: "Only reads can be batched.", status: 400 };
    } else if (query.includes(NOTIFICATIONS_BOARD_ID) || JSON.stringify(variables ?? {}).includes(NOTIFICATIONS_BOARD_ID)) {
      results[index] = { error: "Notifications are only available through /api/notifications.", status: 403 };
    } else if (namesDatabaseBoard(query, variables)) {
      results[index] = { error: "This board is kept in the database now; reload the page to use the new version.", status: 409 };
    } else if (refusals[index]) {
      results[index] = { error: refusals[index].error, status: refusals[index].status };
    } else {
      reads.push({ index, request: { query, variables, cacheTtlMs } });
    }
  });

  try {
    const fetched = await readMany(reads.map((read) => read.request));

    reads.forEach((read, position) => {
      const result = fetched[position];

      results[read.index] = result.error
        ? { error: result.error.status ? result.error.message : "Request to Monday failed.", status: result.error.status ?? 500 }
        : { data: stripSensitive(result.data) };
    });

    res.json({ results });
  } catch (err) {
    if (sendRateLimited(res, err)) {
      return;
    }

    console.error(err);
    res.status(500).json({ error: "Request to Monday failed." });
  }
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

// The only job of this server: hold the Monday API token server-side and
// forward file uploads to Monday's /v2/file endpoint. Browsers can never
// call that endpoint directly - it doesn't send CORS headers - so this is
// the minimum needed to make file uploads work at all.
app.post("/api/upload", requireAuth, upload.single("file"), async (req, res) => {
  const { itemId, columnId } = req.body;
  const file = req.file;

  if (!itemId || !columnId || !file) {
    return res.status(400).json({ error: "itemId, columnId and file are all required." });
  }

  if (!ITEM_ID_PATTERN.test(itemId) || !COLUMN_ID_PATTERN.test(columnId)) {
    return res.status(400).json({ error: "Invalid itemId or columnId." });
  }

  // Protected file columns have their own routes, which check access and
  // record who uploaded them.
  const protectedFileColumn = PROTECTED_FILE_COLUMNS.find((column) => column.columnId === columnId);

  if (protectedFileColumn) {
    return res.status(403).json({ error: protectedFileColumn.error });
  }

  try {
    let assetId;

    try {
      assetId = await addFileToColumn(itemId, columnId, file);
    } catch (err) {
      if (!err.mondayErrors) throw err;

      console.error(err.mondayErrors);
      return res.status(502).json({ error: err.message });
    }

    // A cached read of this item's file column is now stale (uploads are
    // Cats-only today - see below).
    clearCache([CATS_BOARD_ID]);

    // Only CatsService.js calls this endpoint today - same hardcoded-board
    // reasoning as the create_update (Communications) case above.
    const actorName = `${req.user.firstName} ${req.user.lastName}`.trim();
    const fieldChanged = resolveColumnLabel(CATS_BOARD_ID, columnId);

    getItemName(itemId).then((name) => {
      const resolvedName = name || `item ${itemId}`;

      logActivity({
        actorId: req.user.sub,
        actorName,
        boardId: CATS_BOARD_ID,
        boardName: "Cats",
        itemId,
        itemName: resolvedName,
        actionType: "Updated",
        description: `${actorName} uploaded a file to ${fieldChanged} on ${resolvedName}`,
        fieldChanged,
        raw: { itemId, columnId, fileName: file.originalname },
      });
    });

    // Boards kept in the database hold a copy of the file column.
    await refreshFileCopy(itemId, columnId);

    res.json({ id: assetId });
  } catch (err) {
    if (sendRateLimited(res, err)) {
      return;
    }

    console.error(err);
    res.status(500).json({ error: "Upload to Monday failed." });
  }
});

// BACKGROUND_JOBS=false starts the server without the Jotform, cat update,
// post-adoption and Monday version checks. For a local server: it shares the
// live database, so these checks would act on live data and notify real staff.
const BACKGROUND_JOBS = process.env.BACKGROUND_JOBS !== "false";

const server = app.listen(PORT, () => {
  console.log(`Upload proxy listening on http://localhost:${PORT}`);
  // Settings first: they carry the MONDAY_API_VERSION pin used by every
  // later Monday request.
  loadAppSettings().finally(() => {
    initAccountState();
    // One call: the real daily limit and today's official usage.
    syncMondayUsageFromMonday();
    // Jotform submissions stored but not yet handled (e.g. arrived while the
    // server was down mid-way). Safe with several servers: each submission
    // is claimed by one.
    if (BACKGROUND_JOBS && isDatabaseEnabled()) {
      processWaitingSubmissions()
        .then((handled) => handled && console.log(`Jotform: handled ${handled} waiting submission(s).`))
        .catch((err) => console.error("Jotform: handling waiting submissions failed.", err));
      // The safety net for missed webhooks: every 30 minutes (jotform/poll.js).
      startJotformChecks();
      // Every 10 minutes: read the Wix rescuer requests (wixRescuerForm/pull.js).
      startWixRescuerPull();
      // Every 6 hours: the check-ins about listed cats (checkIns/schedule.js). They replace the staff
      // reminder every 3 months (catUpdates/check.js), which is no longer started. The clocks and the
      // "Update received" button of the cat page still work.
      startCheckInSchedule();
      // Every 6 hours: chase what the cat forms still need (catForm/chase.js).
      startCatFormChase();
      // Every hour, sent once a day at 9am UAE time: the daily list for each Rescue Partner (partnerDigest/run.js).
      startPartnerDigest();
      startApplicantChase();
      startPaymentReminders();
      // Every 6 hours: the checklist of an adopted cat, due 2 weeks before the flight (goingHome/reminders.js).
      startGoingHomeReminders();
      // Every 6 hours: unanswered flight dates and the countdown of a cat on a flight (flights/reminders.js).
      startFlightReminders();
      // Daily: remind the staff of post-adoption check-ins (postAdoption/reminders.js).
      startPostAdoptionReminders();
    }
  });
  if (BACKGROUND_JOBS) startMondayApiVersionChecks();
  startKeepAlive();
  // Nightly database -> Monday sync, only where SYNC_ENABLED=true (Render).
  startSyncSchedule();
});

// Node ends a request that is not fully received within 5 minutes. A 250 MB home video from a phone on a slow
// connection (5 Mbps up is about 7 minutes) needs longer, so the limit is 15 minutes. Every other route is held to 5
// minutes again by the middleware before express.json above.
server.requestTimeout = 15 * 60 * 1000;

// A normal stop (Render redeploy/sleep, Ctrl+C, node --watch restart)
// writes the activity-log entries still waiting in the buffer first.
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.once(signal, async () => {
    try {
      await flushActivityLog();
    } finally {
      process.exit(0);
    }
  });
}
