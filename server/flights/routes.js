import { ROLES } from "../../src/constants/roles.js";
import { PARTY_LABEL } from "../../src/constants/flights.js";
import { StoreError } from "../database/boardStore.js";
import { isDatabaseEnabled } from "../database/db.js";
import { isDatabaseBoard } from "../database/switches.js";
import { InputError } from "../database/boardRecords.js";
import { answer } from "../httpAnswer.js";
import { requireApplicationAccess } from "../applicationAccess.js";
import { handle, ownCat, onlyInDatabase as portalOnlyInDatabase } from "../rescuerPortal/routes.js";
import { makeLimiter, tooMany } from "../publicForms/routes.js";
import { clientKey } from "../clientAddress.js";
import { longDate } from "../mail/goingHomeEmails.js";
import { markOpened } from "../applicantLinks/store.js";
import { toCsv } from "./export.js";
import { proposalState } from "./rules.js";
import { flightView, waitingView, eligibleCats, flightSummary, exportRows, cardOf, loadDetails } from "./view.js";
import * as service from "./service.js";
import * as store from "./store.js";

// Flights and flight day (client brief, 30 Nov 2026, section 5; docs/flights.md).
//
//   Staff (Admins):
//     GET  /api/flights                                  { flights, waiting }
//     GET  /api/flights/eligible-cats                    cats whose adoption is approved and who are on no flight
//     POST /api/flights                                  { kind, name, flightDate?, ... } makes a flight
//     GET  /api/flights/:id                              { flight, cats }
//     POST /api/flights/:id                              changes the flight (and the Travel record of its cats)
//     POST /api/flights/:id/cats                         { catIds } puts cats (with the cats of their application) on the flight
//     POST /api/flights/:id/cats/:catId/remove           takes a cat (and its application's cats) off the flight
//     POST /api/flights/:id/send-date                    { again? } emails the proposed date
//     POST /api/flights/:id/status                       { status } booked, departed, landed or cancelled
//     POST /api/flights/:id/emails/:kind                 guide, details, departed, landed or briefing, to those who have not had it
//     POST /api/flights/:id/collection                   emails the collection form to those who have not chosen
//     POST /api/flights/:id/applications/:applicationId/collection   { action: "send" | "set", region?, choice?, note? }
//     POST /api/flights/:id/cats/:catId/step             { step, value?, undo? } a step of the countdown, for the Rescue Partner
//     GET  /api/flights/:id/export.csv                   the sheet for the transport agent
//   Staff (Admins and the application's Case Owner):
//     GET  /api/applications/:id/flight                  the application's flight for the Travel tab
//   Rescue Partner (their own cats):
//     GET  /api/rescuer-portal/cats/:id/flight           the countdown
//     POST /api/rescuer-portal/cats/:id/flight/step      { step, value?, undo? }
//   Nobody signed in (the code in the address is the credential):
//     GET|POST /api/public/flight-date/:code             { answer: "yes" | "no" }
//     GET|POST /api/public/collection/:code              { choice, note? }
//     GET|POST /api/public/drop-off/:code                the foster confirms the hand-over

const HOUR_MS = 60 * 60 * 1000;
const readLimit = makeLimiter(120, HOUR_MS);
const writeLimit = makeLimiter(30, HOUR_MS);
const PUBLIC_GONE = { error: "This link does not work any more. Please reply to the email you got from IBKT and we will help." };

const bad = (message, status = 400) => new StoreError(message, status);

// ---- staff

async function listAll() {
  const flights = await store.listFlights();
  const summaries = [];

  for (const flight of flights) {
    const rows = await store.flightCatsOf(flight.id);
    const confirmations = await store.confirmationsOf(rows.map((row) => row.catId));
    const states = rows.map((row) => confirmations.filter((item) => item.catId === row.catId));

    summaries.push(flightSummary(flight, { cats: rows.length, confirmed: states.filter((rowsOfCat) => proposalState(rowsOfCat) === "confirmed").length, ready: 0 }));
  }

  return { flights: summaries, waiting: await waitingView() };
}

async function applicationFlight(applicationId) {
  const rows = (await store.catsOfApplication(applicationId)).filter((row) => row.state === "on_flight");

  if (rows.length === 0) {
    const waiting = (await store.catsOfApplication(applicationId)).find((row) => row.state === "waiting");

    return { flight: null, cats: [], waiting: waiting ? (waiting.waitingReason ?? "Waiting for a later flight.") : null };
  }

  const flight = await store.getFlight(rows[0].flightId);
  const details = await loadDetails(flight, rows);

  return { flight: flightSummary(flight, { cats: rows.length }), cats: details.map((item) => cardOf(item)), waiting: null };
}

function csvResponse(res, flight, rows) {
  const name = `flight-${String(flight.id)}-${String(flight.flightDate ?? "undated")}.csv`.replace(/[^\w.-]/g, "_");

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${name}"`);
  res.send(toCsv(rows));
}

// ---- the Rescue Partner

async function rescuerCountdown(req) {
  const cat = await ownCat(req, req.params.id);

  return service.countdownView(cat);
}

async function rescuerStep(req) {
  const cat = await ownCat(req, req.params.id);
  const { step, value, undo } = req.body ?? {};

  await service.setPrepStep({ catId: cat.id, step, value: value ?? null, undo: Boolean(undo), source: "rescuer" });

  return service.countdownView(cat);
}

// ---- registration

export function registerFlightRoutes(app, { requireAuth, requireAdmin, requireAnyAuth }) {
  const onlyInDatabase = (req, res, next) =>
    isDatabaseEnabled() && isDatabaseBoard("applications") && isDatabaseBoard("cats") ? next() : res.status(409).json({ error: "Applications and cats are still kept on Monday on this server." });
  const guard = [requireAuth, requireAdmin, onlyInDatabase];
  const run = (work) => (req, res) => answer(res, (async () => work(req))(), "flight");
  const actor = (req) => service.actorOfUser(req.user);

  app.get("/api/flights", ...guard, run(() => listAll()));
  app.get("/api/flights/eligible-cats", ...guard, run(() => eligibleCats()));
  app.post("/api/flights", ...guard, run(async (req) => ({ flight: await service.createFlight(req.body, actor(req)) })));
  app.get("/api/flights/:id", ...guard, run(async (req) => flightView(await service.needFlight(req.params.id))));
  app.post("/api/flights/:id", ...guard, run((req) => service.changeFlight(req.params.id, req.body, actor(req))));
  app.post("/api/flights/:id/cats", ...guard, run((req) => service.addCats(req.params.id, req.body?.catIds, actor(req))));
  app.post("/api/flights/:id/cats/:catId/remove", ...guard, run((req) => service.removeCat(req.params.id, req.params.catId, actor(req))));
  app.post("/api/flights/:id/send-date", ...guard, run((req) => service.sendProposal(req.params.id, { again: Boolean(req.body?.again) }, actor(req))));
  app.post("/api/flights/:id/status", ...guard, run((req) => service.setStatus(req.params.id, req.body?.status, actor(req))));
  app.post("/api/flights/:id/emails/:kind", ...guard, run(async (req) => ({ emails: await service.sendDayEmails(req.params.id, req.params.kind, actor(req)), view: await flightView(await service.needFlight(req.params.id)) })));
  app.post("/api/flights/:id/collection", ...guard, run((req) => service.sendCollections(req.params.id, actor(req))));

  app.post(
    "/api/flights/:id/applications/:applicationId/collection",
    ...guard,
    run(async (req) => {
      const flight = await service.needFlight(req.params.id);
      const { action, region, choice, note } = req.body ?? {};

      if (action === "send") await service.sendCollection(req.params.applicationId, { region: region ?? null }, actor(req));
      else if (action === "set") await service.setCollectionByStaff(req.params.applicationId, { region, choice, note }, actor(req));
      else throw bad("Choose send or set.");

      return flightView(flight);
    }),
  );

  app.post(
    "/api/flights/:id/cats/:catId/step",
    ...guard,
    run(async (req) => {
      const flight = await service.needFlight(req.params.id);
      const row = await store.getFlightCat(req.params.catId);

      if (!row || row.flightId !== flight.id) throw bad("That cat is not on this flight.", 404);

      const { step, value, undo } = req.body ?? {};

      await service.setPrepStep({ catId: row.catId, step, value: value ?? null, undo: Boolean(undo), source: "staff" });

      return flightView(flight);
    }),
  );

  app.get("/api/flights/:id/export.csv", ...guard, (req, res) => {
    service
      .needFlight(req.params.id)
      .then(async (flight) => csvResponse(res, flight, await exportRows(flight)))
      .catch((err) => {
        if (err instanceof StoreError) return res.status(err.status ?? 400).json({ error: err.message });
        console.error("flight export:", err);
        res.status(500).json({ error: "The export failed." });
      });
  });

  const allowed = requireApplicationAccess("flight");

  app.get("/api/applications/:id/flight", requireAuth, onlyInDatabase, allowed, run((req) => applicationFlight(req.params.id)));

  // The Rescue Partner's countdown.
  const onlyRescuer = (req, res, next) => (req.user?.role === ROLES.RESCUER ? next() : res.status(403).json({ error: "Only rescuers can use this." }));
  const portal = [requireAnyAuth, onlyRescuer, portalOnlyInDatabase];

  app.get("/api/rescuer-portal/cats/:id/flight", ...portal, (req, res) => handle(res, () => rescuerCountdown(req), "flight countdown"));
  app.post("/api/rescuer-portal/cats/:id/flight/step", ...portal, (req, res) => handle(res, () => rescuerStep(req), "flight countdown"));

  registerPublicRoutes(app);
}

// ---- the links in the emails

function registerPublicRoutes(app) {
  const open = (req, res, next) => {
    if (!isDatabaseEnabled() || !isDatabaseBoard("cats") || !isDatabaseBoard("applications")) return res.status(503).json({ error: "This page isn't open on this server yet." });

    const wait = readLimit(clientKey(req.ip));

    return wait ? tooMany(res, wait) : next();
  };

  // One handler for each: a work function that resolves to the body, or null for a link that does not work. A plain 404 for
  // every link that does not work, so a code cannot be told apart from a wrong one.
  const publicRoute = (method, path, work, { limited = false } = {}) => {
    app[method](path, open, async (req, res) => {
      try {
        if (limited && req.body?.website) return res.json({ ok: true });

        if (limited) {
          const wait = writeLimit(clientKey(req.ip));

          if (wait) return tooMany(res, wait);
        }

        const body = await work(req);

        if (body === null) return res.status(404).json(PUBLIC_GONE);

        res.json(body);
      } catch (err) {
        if (err instanceof StoreError || err instanceof InputError) return res.status(err instanceof StoreError ? (err.status ?? 400) : 400).json({ error: err.message });

        console.error("Flights: a public link failed.", err);
        res.status(404).json(PUBLIC_GONE);
      }
    });
  };

  publicRoute("get", "/api/public/flight-date/:code", async (req) => {
    const found = await service.openDateLink(req.params.code);

    if (!found) return null;

    markOpened(found.link.id).catch(() => {});

    return { state: found.state, answer: found.answer ?? null, catNames: found.catNames, date: found.date, dateLabel: longDate(found.date), party: PARTY_LABEL[found.party] };
  });

  publicRoute("post", "/api/public/flight-date/:code", (req) => service.answerDate(req.params.code, req.body?.answer), { limited: true });

  publicRoute("get", "/api/public/collection/:code", async (req) => {
    const found = await service.openCollectionLink(req.params.code);

    if (!found) return null;

    markOpened(found.link.id).catch(() => {});

    return { catNames: found.catNames, region: found.collection.region, options: found.options, choice: found.collection.choice, note: found.collection.note };
  });

  publicRoute("post", "/api/public/collection/:code", (req) => service.answerCollection(req.params.code, { choice: req.body?.choice, note: req.body?.note }), { limited: true });

  publicRoute("get", "/api/public/drop-off/:code", async (req) => {
    const found = await service.openDropoffLink(req.params.code);

    if (!found) return null;

    markOpened(found.link.id).catch(() => {});

    return { catName: found.cat.name, date: found.flight.flightDate, dateLabel: longDate(found.flight.flightDate), done: found.done };
  });

  publicRoute("post", "/api/public/drop-off/:code", (req) => service.confirmDropoff(req.params.code), { limited: true });
}
