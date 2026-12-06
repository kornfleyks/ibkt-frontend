import { isAdminRole } from "../src/constants/roles.js";
import { listApplications } from "./applications.js";

// Which cats a staff user may see (client brief, 2 Dec 2026). Admins and Super Admins see every cat. A Volunteer sees only
// the cats of the applications they work on: the cats linked to an application of which they are the Case Owner or the
// Assigned Volunteer. A cat has no owner of its own, so it is worked out from the applications each time.

// The ids of the cats the user may see, or null when the user may see them all.
export async function visibleCatIds(user) {
  if (isAdminRole(user.role)) return null;

  const me = String(user.sub);
  const ids = new Set();

  for (const application of await listApplications()) {
    if (String(application.caseOwnerId ?? "") !== me && String(application.assignedVolunteerId ?? "") !== me) continue;

    for (const id of application.linkedCatIds ?? []) ids.add(String(id));
  }

  return ids;
}

// The cats from a list that the user may see.
export async function onlyVisibleCats(cats, user) {
  const ids = await visibleCatIds(user);

  return ids ? cats.filter((cat) => ids.has(String(cat.id))) : cats;
}

// Guards every /api/cats/:id route, including the ones other modules register (advert, travel, files, check-ins, foster
// profiles). A cat the user may not see answers 404, the same as a cat that does not exist. Routes under /api/cats that are
// not a cat id (options, bonded) and the cat list itself (filtered by onlyVisibleCats) pass.
export function registerCatAccess(app, { requireAuth }) {
  app.use("/api/cats", requireAuth, async (req, res, next) => {
    const id = req.path.match(/^\/(\d+)(\/|$)/)?.[1];

    if (!id || isAdminRole(req.user.role)) return next();

    try {
      if ((await visibleCatIds(req.user)).has(id)) return next();

      res.status(404).json({ error: "Cat not found." });
    } catch (err) {
      console.error("Cat access:", err);
      res.status(500).json({ error: "The cat request failed." });
    }
  });
}
