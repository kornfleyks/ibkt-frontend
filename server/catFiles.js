import { ROLES, canSeeSensitiveFields } from "../src/constants/roles.js";
import { isDatabaseBoard } from "./database/switches.js";
import { send } from "./database/boardRecords.js";
import { mondayDirectRequest } from "./mondayClient.js";
import { getCat } from "./cats.js";
import { handle, ownCat, onlyInDatabase as portalOnlyInDatabase } from "./rescuerPortal/routes.js";

// What was submitted, to look at (client brief, 2 Dec 2026): photos as thumbnails that
// open full size, videos that play, documents that open in a viewer. A file on Monday has
// no address the browser may open on its own, so the server asks Monday for a short-lived
// public link of each file (one call for all the files of a cat) once it has checked that
// the person may see the cat's files. The answer is kept for a few minutes.
//
//   GET /api/cats/:id/file-links                  staff: { photos, videos, medicalDocuments, passportFile }
//   GET /api/rescuer-portal/cats/:id/file-links   a Rescue Partner's own cat: the same
//
// Each list is [{ assetId, name, url, extension }]. Passport pages are for the people who may
// see sensitive details (Admins and the Super Admin): for anyone else the list is empty. Files
// of a cat are only linked when they are in one of the cat's own file columns.

const KINDS = ["photos", "videos", "medicalDocuments", "passportFile"];
const CACHE_MS = 10 * 60 * 1000;
const cache = new Map();

// { assetId: { url, extension } } for the assets, with one Monday call for the ones not kept.
export async function linksFor(assetIds) {
  const now = Date.now();
  const missing = assetIds.filter((id) => !(cache.get(id)?.until > now));

  if (missing.length > 0) {
    const data = await mondayDirectRequest(`query ($ids: [ID!]!) { assets(ids: $ids) { id public_url file_extension } }`, { ids: missing });

    for (const asset of data.assets ?? []) {
      if (asset.public_url) cache.set(String(asset.id), { url: asset.public_url, extension: String(asset.file_extension ?? "").replace(/^\./, "") || null, until: now + CACHE_MS });
    }
  }

  return Object.fromEntries(assetIds.map((id) => [id, cache.get(id)]).filter(([, entry]) => entry));
}

// The links of the cat's files of the kinds `kinds`: { kind: [{ assetId, name, url, extension }] }.
export async function catLinks(cat, kinds) {
  const wanted = kinds.flatMap((kind) => (cat[kind] ?? []).map((file) => String(file.assetId)));
  const links = await linksFor([...new Set(wanted)]);

  return Object.fromEntries(
    kinds.map((kind) => [
      kind,
      (cat[kind] ?? []).map((file) => ({ assetId: String(file.assetId), name: file.name, url: links[String(file.assetId)]?.url ?? null, extension: links[String(file.assetId)]?.extension ?? null })),
    ]),
  );
}

export function registerCatFileRoutes(app, { requireAuth, requireAnyAuth }) {
  const onlyInDatabase = (req, res, next) =>
    isDatabaseBoard("cats") ? next() : res.status(409).json({ error: "Cats are still kept on Monday on this server." });

  app.get("/api/cats/:id/file-links", requireAuth, onlyInDatabase, (req, res) =>
    send(
      res,
      (async () => {
        const cat = await getCat(req.params.id);

        if (!cat) return null;

        // Passport pages: only the roles that may see sensitive details.
        const kinds = canSeeSensitiveFields(req.user.role) ? KINDS : KINDS.filter((kind) => kind !== "passportFile");
        const links = await catLinks(cat, kinds);

        return { ...links, ...(kinds.includes("passportFile") ? {} : { passportFile: [] }) };
      })(),
      "cat files request",
    ),
  );

  app.get("/api/rescuer-portal/cats/:id/file-links", requireAnyAuth, (req, res, next) => (req.user?.role === ROLES.RESCUER ? next() : res.status(403).json({ error: "Only rescuers can use this." })), portalOnlyInDatabase, (req, res) =>
    handle(
      res,
      async () => {
        const cat = await ownCat(req, req.params.id);

        return catLinks(cat, KINDS);
      },
      "rescuer file links",
    ),
  );
}

