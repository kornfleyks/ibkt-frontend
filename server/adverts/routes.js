import { CATS } from "../../src/constants/boards/cats.js";
import { ROLES, isSuperAdminRole } from "../../src/constants/roles.js";
import { answer, HttpError } from "../httpAnswer.js";
import { actorOf } from "../database/boardRecords.js";
import { requireSuperAdmin } from "../auth.js";
import { logActivity } from "../activityLog.js";
import { getCat } from "../cats.js";
import { handle, ownCat, onlyInDatabase } from "../rescuerPortal/routes.js";
import { writeAdvert, reviewAdvert, advertSettings, detailsHashOf, AdvertError } from "./generate.js";
import { saveVersion, latestVersion, liveVersion, getVersion, listVersions, approveVersion } from "./store.js";
import { mechanicalChecks, AVAILABILITY_LINE } from "./rules.js";
import { advertSubject, readinessOf, factsOf } from "./group.js";
import { queueWebsiteListing, listWebsiteListings } from "./website.js";

// The advert of a cat (the Advert tab of the cat page), in Mia's format: a tagline, the front window
// copy, the full profile and internal notes that are never published (docs/cat-adverts.md).
//
//   GET  /api/cats/:id/advert            the state: the live advert, the working copy, the checks, why Approve is not possible
//   POST /api/cats/:id/advert/write      writes the advert again when none was written (e.g. the first attempt failed)
//   POST /api/cats/:id/advert/change     { instruction } Ask Queenie to change the working copy
//   POST /api/cats/:id/advert/edit       { tagline, frontWindow, body, internalNotes } saves a manual edit as a new version
//   POST /api/cats/:id/advert/check      runs the checks on the working copy again
//   POST /api/cats/:id/advert/restore    { versionId } makes an older version the working copy
//   POST /api/cats/:id/advert/approve    { draftId, readChecks } Super Admin only: makes the draft the live advert
//   GET  /api/rescuer-portal/cats/:id/advert   a Rescue Partner's own cat: the live advert, read only, without internal notes
//   GET  /api/website-listings           Admins: the approved adverts kept ready for the website (nothing is posted yet)
//
// Approving makes a version live and locks nothing. While a live version exists, only a Super Admin (Mia)
// can write, change, edit or restore, and the live version stays live until she approves a newer one.
// Before the first approval any staff member can edit the draft.

const ID_PATTERN = /^\d+$/;
const FIELD_LIMITS = { tagline: 200, frontWindow: 1200, body: 8000, internalNotes: 3000 };
const INSTRUCTION_LIMIT = 1000;
const HISTORY_LIMIT = 30;

async function catOf(req) {
  if (!ID_PATTERN.test(req.params.id)) throw new HttpError(400, "Invalid cat id.");

  const cat = await getCat(req.params.id);

  if (!cat) throw new HttpError(404, "Cat not found.");

  // A bonded group has one advert, kept under its lowest cat id: every cat of the group reads and writes the same one.
  return advertSubject(cat);
}

const byOf = (req) => ({ id: String(req.user.sub), name: actorOf(req).name });

function toHttpError(err) {
  return err instanceof AdvertError ? new HttpError(err.status, err.message) : err;
}

// The checks of a version for the screen: the rules that can be tested are worked out again now
// (a name may have been added to the cat since), the review of Claude is the one that was kept.
function checksOf(version, cat) {
  if (!version?.body) return null;

  return {
    mechanical: mechanicalChecks(version, cat),
    factCheck: version.checks?.factCheck ?? null,
    voiceCheck: version.checks?.voiceCheck ?? null,
    error: version.checks?.error ?? (version.checks ? null : "The checks have not run yet."),
    ranAt: version.checks?.ranAt ?? null,
  };
}

// Why the draft cannot be approved yet: [text]. Empty when it can.
function blockersOf(cat, working, checks) {
  const reasons = [];

  if (!working || working.status !== "draft") return ["There is no draft to approve."];
  if (readinessOf(cat).length > 0) reasons.push(cat.cats ? "A cat of the group does not pass the listing check yet." : "The cat does not pass the listing check yet.");
  if (!working.tagline || !working.frontWindow || !working.body) reasons.push("The draft has no tagline, front window copy or profile. Write it again or edit it.");
  if (checks?.error) reasons.push(`${checks.error} Press "Check again".`);

  for (const issue of checks?.mechanical ?? []) if (issue.severity === "block") reasons.push(issue.message);

  return reasons;
}

// The whole state of a cat's advert for the Advert tab.
async function stateOf(cat, role) {
  const [latest, live, versions] = await Promise.all([latestVersion(cat.id), liveVersion(cat.id), listVersions(cat.id, HISTORY_LIMIT)]);
  const working = latest && latest.id !== live?.id ? latest : null;
  const checks = checksOf(working, cat);
  // The kept checks are sent separately, with the rules worked out again.
  const strip = (version) => {
    const rest = { ...version };

    delete rest.checks;

    return rest;
  };

  return {
    enabled: advertSettings().enabled,
    missing: readinessOf(cat).map((problem) => problem.label),
    // The cats this advert is for when it is a joint advert for a bonded group.
    group: cat.cats ? cat.cats.map((member) => ({ id: member.id, name: member.name })) : null,
    availability: AVAILABILITY_LINE,
    factsLine: factsOf(cat),
    // The live advert is "needs review" when the cat's details are no longer the ones it was written from.
    needsReview: Boolean(live?.reviewRequestedAt) || (Boolean(live?.detailsHash) && live.detailsHash !== detailsHashOf(cat)),
    // Why: an accepted update asked for it, or the details changed.
    needsReviewReason: live?.reviewRequestedAt ? "News from an accepted update changes what the advert says." : null,
    live: live ? strip(live) : null,
    working: working ? { ...strip(working), checks } : null,
    // After the first approval only Mia changes the advert.
    canChange: !live || isSuperAdminRole(role),
    canApprove: isSuperAdminRole(role),
    blockers: isSuperAdminRole(role) ? blockersOf(cat, working, checks) : [],
    versions: versions.map((version) => ({
      id: version.id,
      status: version.status,
      reason: version.reason,
      instruction: version.instruction,
      createdBy: version.createdBy,
      createdAt: version.createdAt,
      isLive: version.id === live?.id,
      preview: String(version.frontWindow ?? version.body ?? version.error ?? "").slice(0, 140),
    })),
  };
}

function log(req, cat, description, field = "Advert") {
  const actor = actorOf(req);

  logActivity({ actorId: actor.id, actorName: actor.name, boardId: CATS.BOARD_ID, boardName: "Cats", itemId: cat.id, itemName: cat.name, actionType: "Updated", description, fieldChanged: field });
}

export function registerAdvertRoutes(app, { requireAuth, requireAdmin, requireAnyAuth }) {
  // After the first approval only a Super Admin changes the advert.
  async function mayChange(req, cat) {
    if (isSuperAdminRole(req.user.role)) return;
    if (await liveVersion(cat.id)) throw new HttpError(403, "Only Mia can change an advert that is approved.");
  }

  app.get("/api/cats/:id/advert", requireAuth, (req, res) =>
    answer(
      res,
      (async () => stateOf(await catOf(req), req.user.role))(),
      "advert",
    ),
  );

  app.post("/api/cats/:id/advert/write", requireAuth, (req, res) =>
    answer(
      res,
      (async () => {
        const cat = await catOf(req);

        await mayChange(req, cat);

        const latest = await latestVersion(cat.id);

        if (latest?.status === "draft" || latest?.status === "approved") throw new HttpError(409, "An advert was already written. Use Ask Queenie to change… to change it.");

        try {
          await writeAdvert(cat, { reason: "retry", by: byOf(req) });
        } catch (err) {
          throw toHttpError(err);
        }

        return stateOf(cat, req.user.role);
      })(),
      "advert",
    ),
  );

  app.post("/api/cats/:id/advert/change", requireAuth, (req, res) =>
    answer(
      res,
      (async () => {
        const cat = await catOf(req);

        await mayChange(req, cat);

        const instruction = typeof req.body?.instruction === "string" ? req.body.instruction.trim() : "";

        if (!instruction) throw new HttpError(400, "Say what Queenie should change.");
        if (instruction.length > INSTRUCTION_LIMIT) throw new HttpError(400, `Keep the change under ${INSTRUCTION_LIMIT} characters.`);

        const [latest, live] = await Promise.all([latestVersion(cat.id), liveVersion(cat.id)]);
        const base = latest?.body ? latest : live;

        if (!base) throw new HttpError(409, "There is no advert to change yet.");

        try {
          await writeAdvert(cat, { reason: "change", by: byOf(req), instruction, base });
        } catch (err) {
          throw toHttpError(err);
        }

        log(req, cat, `${actorOf(req).name} asked Queenie to change the advert of ${cat.name}: ${instruction}`);

        return stateOf(cat, req.user.role);
      })(),
      "advert",
    ),
  );

  app.post("/api/cats/:id/advert/edit", requireAuth, (req, res) =>
    answer(
      res,
      (async () => {
        const cat = await catOf(req);

        await mayChange(req, cat);

        const advert = {};

        for (const [key, limit] of Object.entries(FIELD_LIMITS)) {
          const value = typeof req.body?.[key] === "string" ? req.body[key].trim() : "";

          if (value.length > limit) throw new HttpError(400, `That text is too long (the limit is ${limit} characters).`);

          advert[key] = value || null;
        }

        if (!advert.tagline || !advert.frontWindow || !advert.body) throw new HttpError(400, "An advert needs a tagline, front window copy and a profile.");

        const version = await saveVersion({ catId: cat.id, status: "draft", ...advert, detailsHash: detailsHashOf(cat), reason: "edit", by: byOf(req) });

        // The checks run on the new text (the review of Claude only when adverts are switched on).
        await reviewAdvert(cat, version).catch((err) => console.error("Advert: the review after an edit failed.", err.message));
        log(req, cat, `${actorOf(req).name} edited the advert of ${cat.name}`);

        return stateOf(cat, req.user.role);
      })(),
      "advert",
    ),
  );

  app.post("/api/cats/:id/advert/check", requireAuth, (req, res) =>
    answer(
      res,
      (async () => {
        const cat = await catOf(req);
        const latest = await latestVersion(cat.id);

        if (!latest?.body) throw new HttpError(409, "There is no advert to check.");

        try {
          await reviewAdvert(cat, latest);
        } catch (err) {
          throw toHttpError(err);
        }

        return stateOf(cat, req.user.role);
      })(),
      "advert",
    ),
  );

  app.post("/api/cats/:id/advert/restore", requireAuth, (req, res) =>
    answer(
      res,
      (async () => {
        const cat = await catOf(req);

        await mayChange(req, cat);

        if (!ID_PATTERN.test(String(req.body?.versionId ?? ""))) throw new HttpError(400, "Choose a version.");

        const old = await getVersion(cat.id, req.body.versionId);

        if (!old?.body) throw new HttpError(404, "That version has no text to use.");

        const version = await saveVersion({
          catId: cat.id,
          status: "draft",
          tagline: old.tagline,
          frontWindow: old.frontWindow,
          body: old.body,
          internalNotes: old.internalNotes,
          detailsHash: detailsHashOf(cat),
          reason: "restore",
          instruction: `Back to the version of ${new Date(old.createdAt).toISOString().slice(0, 10)}`,
          by: byOf(req),
        });

        await reviewAdvert(cat, version).catch((err) => console.error("Advert: the review after a restore failed.", err.message));
        log(req, cat, `${actorOf(req).name} went back to an earlier version of the advert of ${cat.name}`);

        return stateOf(cat, req.user.role);
      })(),
      "advert",
    ),
  );

  // Only Mia approves. The draft she approves is the one she was looking at (draftId), the cat must
  // pass the listing check, the checks must have run, and no rule of the voice may be broken.
  app.post("/api/cats/:id/advert/approve", requireAuth, requireSuperAdmin, (req, res) =>
    answer(
      res,
      (async () => {
        const cat = await catOf(req);

        if (!ID_PATTERN.test(String(req.body?.draftId ?? ""))) throw new HttpError(400, "Say which draft you are approving.");

        const latest = await latestVersion(cat.id);

        if (!latest || String(latest.id) !== String(req.body.draftId) || latest.status !== "draft") {
          throw new HttpError(409, "The advert changed while you were looking at it. Look at it again before approving.");
        }

        const checks = checksOf(latest, cat);
        const blockers = blockersOf(cat, latest, checks);

        if (blockers.length > 0) throw new HttpError(409, blockers[0]);

        // Anything the fact check found has to have been read.
        if ((checks.factCheck?.length ?? 0) + (checks.voiceCheck?.length ?? 0) > 0 && req.body?.readChecks !== true) {
          throw new HttpError(409, "The checks found something. Read it and confirm that you have, then approve.");
        }

        const approved = await approveVersion({ catId: cat.id, draftId: latest.id, by: byOf(req), detailsHash: detailsHashOf(cat) });

        if (!approved) throw new HttpError(409, "The advert changed while you were looking at it. Look at it again before approving.");

        // Kept ready for the website: nothing is posted yet (adverts/website.js).
        await queueWebsiteListing(cat, approved);
        log(req, cat, `${actorOf(req).name} approved the advert of ${cat.name}`);

        return stateOf(cat, req.user.role);
      })(),
      "advert",
    ),
  );

  // A Rescue Partner sees the approved advert of their own cat, read only, so they can spot
  // anything wrong about their cat and tell IBKT (Mia, 29 Nov). The internal notes are not sent.
  app.get(
    "/api/rescuer-portal/cats/:id/advert",
    requireAnyAuth,
    (req, res, next) => (req.user?.role === ROLES.RESCUER ? next() : res.status(403).json({ error: "Only rescuers can use this." })),
    onlyInDatabase,
    (req, res) =>
      handle(
        res,
        async () => {
          const own = await ownCat(req, req.params.id);
          // The advert of a bonded group is kept under its lowest cat id.
          const cat = await advertSubject(own);
          const live = await liveVersion(cat.id);

          if (!live) return { live: null };

          return {
            live: { tagline: live.tagline, frontWindow: live.frontWindow, body: live.body, factsLine: factsOf(cat), availability: AVAILABILITY_LINE, approvedAt: live.createdAt },
          };
        },
        "rescuer advert",
      ),
  );

  app.get("/api/website-listings", requireAuth, requireAdmin, (req, res) => answer(res, listWebsiteListings().then((listings) => ({ listings })), "website listings"));
}
