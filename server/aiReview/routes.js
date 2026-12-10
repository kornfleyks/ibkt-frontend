import { requireApplicationAccess } from "../applicationAccess.js";
import { answer } from "../httpAnswer.js";
import { actorOf, InputError } from "../database/boardRecords.js";
import { reviewState, startReview, acceptReview, discardReview, getReview } from "./reviews.js";
import { matchShortlist } from "./matching.js";

// AI reviews of an application (the Overview's AI Review card and the
// Screening tab). Admins and the application's Case Owner only.
//
//   GET  /api/applications/:id/ai                      { provider, available, mock, draft | null, runs }
//   POST /api/applications/:id/ai/reviews              { kind: "form_review" | "references_review" | "decision_brief" | "debrief" } -> { run }
//   GET  /api/applications/:id/ai/reviews/:runId       { run } with its input
//   POST /api/applications/:id/ai/reviews/:runId/accept   -> { run, values }
//   POST /api/applications/:id/ai/reviews/:runId/discard  -> { run }

function runIdOf(req) {
  if (!/^\d+$/.test(req.params.runId ?? "")) throw new InputError("Invalid AI review id.");

  return req.params.runId;
}

function person(req) {
  return { id: String(req.user.sub), name: actorOf(req).name, role: req.user.role };
}

export function registerAiReviewRoutes(app, { requireAuth }) {
  const allowed = requireApplicationAccess("AI reviews");
  const base = "/api/applications/:id/ai";
  const run = (work) => (req, res) => answer(res, (async () => work(req))(), "AI review");

  app.get(base, requireAuth, allowed, run((req) => reviewState(req.params.id)));

  // Ask Queenie's shortlist of cats for an application (matching.js). Admins and the application's Case Owner, as on
  // the Matching page, where a Volunteer sees only the applications they own. It answers from the application's
  // answers, so someone who cannot open the application must not get it.
  app.post(
    "/api/applications/:id/match-shortlist",
    requireAuth,
    allowed,
    run(async (req) => {
      if (!/^\d+$/.test(req.params.id)) throw new InputError("Invalid application id.");

      return matchShortlist({ applicationId: req.params.id, actor: actorOf(req), userId: req.user.sub });
    }),
  );

  app.post(
    `${base}/reviews`,
    requireAuth,
    allowed,
    run(async (req) => ({ run: await startReview({ applicationId: req.params.id, kindKey: req.body?.kind, actor: actorOf(req), uploader: person(req) }) })),
  );

  app.get(`${base}/reviews/:runId`, requireAuth, allowed, run((req) => getReview(req.params.id, runIdOf(req))));

  app.post(`${base}/reviews/:runId/accept`, requireAuth, allowed, run((req) => acceptReview({ applicationId: req.params.id, runId: runIdOf(req), actor: person(req) })));

  app.post(`${base}/reviews/:runId/discard`, requireAuth, allowed, run((req) => discardReview({ applicationId: req.params.id, runId: runIdOf(req), actor: person(req) })));
}
