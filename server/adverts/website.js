import { query } from "../database/db.js";
import { factsLine, AVAILABILITY_LINE } from "./rules.js";
import { factsOf } from "./group.js";

// The groundwork for posting an approved advert to the website (brief item 2.3, Mia 2 Dec 2026:
// "when Mia approves an advert, we post it via the Wix API", to be researched). Nothing is posted
// to Wix yet. When Mia approves a version, this keeps the advert as the website will need it in the
// table cat_website_listings, one row for each cat, replaced by each new approval, with the status
// "ready". The day the Wix side is known, one function posts a row and moves its status to
// "published" or "failed" (publishListing in server/website/publish.js is the place for that, and
// nothing calls it today).
//
// The payload follows the fields of the website's "Cats (new)" collection as the brief of 30 Nov lists
// them: the headline, the teaser (the front window copy), the full profile, the compatibility
// answers, the photos and the videos. The slug, the age band, "can go to" and "special needs" are
// not in Oriel yet (they come with the move of the real cats), so they are not in the payload.

const text = (value) => String(value ?? "").trim();

// What goes to the website for an approved version of a cat's advert. `files` is
// { photos, videos } as the cat record lists them ({ assetId, name }), so the photos and videos
// that were live when the advert was approved are known; their links are made when they are posted.
const filesOf = (cat) => ({
  photos: (cat.photos ?? []).map(({ assetId, name }) => ({ assetId: String(assetId), name })),
  videos: (cat.videos ?? []).map(({ assetId, name }) => ({ assetId: String(assetId), name })),
});

const compatibilityOf = (cat) => ({
  children: text(cat.reactionChildren) || text(cat.childFriendly),
  otherCats: text(cat.reactionOtherCats) || text(cat.catFriendly),
  dogs: text(cat.reactionDogs) || text(cat.dogFriendly),
  indoorOnly: cat.indoorOnly,
});

// A bonded group has ONE listing (brief 2.7), kept under its lowest cat id like its advert: the group's name ("Luca and Leo"),
// the photos and videos of every cat, and each cat's own age, facts and answers in `cats`.
function groupPayload(subject, version) {
  const members = subject.cats.map((cat) => ({
    catId: String(cat.id),
    catCode: cat.catCode || null,
    name: cat.name,
    gender: text(cat.gender) || null,
    facts: factsLine(cat),
    dateOfBirth: text(cat.dateOfBirth) || null,
    compatibility: compatibilityOf(cat),
    ...filesOf(cat),
  }));

  return {
    catId: String(subject.id),
    catCode: subject.catCode || null,
    name: subject.name,
    headline: version.tagline,
    teaser: version.frontWindow,
    availability: AVAILABILITY_LINE,
    facts: factsOf(subject),
    fullProfile: version.body,
    cats: members,
    bondedWithIds: members.slice(1).map((member) => member.catId),
    photos: members.flatMap((member) => member.photos.map((file) => ({ ...file, catId: member.catId }))),
    videos: members.flatMap((member) => member.videos.map((file) => ({ ...file, catId: member.catId }))),
    advertVersionId: version.id,
    approvedBy: version.createdBy?.name ?? null,
    approvedAt: version.createdAt,
  };
}

export function buildWebsitePayload(cat, version) {
  if (cat.cats) return groupPayload(cat, version);

  return {
    catId: String(cat.id),
    catCode: cat.catCode || null,
    name: cat.name,
    headline: version.tagline,
    teaser: version.frontWindow,
    availability: AVAILABILITY_LINE,
    facts: factsLine(cat),
    fullProfile: version.body,
    compatibility: {
      children: text(cat.reactionChildren) || text(cat.childFriendly),
      otherCats: text(cat.reactionOtherCats) || text(cat.catFriendly),
      dogs: text(cat.reactionDogs) || text(cat.dogFriendly),
      indoorOnly: cat.indoorOnly,
    },
    dateOfBirth: text(cat.dateOfBirth) || null,
    bondedWithIds: cat.bondedWithIds ?? [],
    bondedWith: text(cat.bondedWith) || null,
    photos: (cat.photos ?? []).map(({ assetId, name }) => ({ assetId: String(assetId), name })),
    videos: (cat.videos ?? []).map(({ assetId, name }) => ({ assetId: String(assetId), name })),
    // Never part of what is posted: the internal notes of the advert.
    advertVersionId: version.id,
    approvedBy: version.createdBy?.name ?? null,
    approvedAt: version.createdAt,
  };
}

// Keeps the approved advert ready for the website. Never throws: the approval is already saved.
export async function queueWebsiteListing(cat, version) {
  try {
    await query(
      `insert into cat_website_listings (cat_id, advert_id, status, payload, error, approved_at, published_at, updated_at)
       values ($1, $2, 'ready', $3, null, now(), null, now())
       on conflict (cat_id) do update
         set advert_id = excluded.advert_id, status = 'ready', payload = excluded.payload, error = null,
             approved_at = now(), published_at = null, updated_at = now()`,
      [Number(cat.id), Number(version.id), JSON.stringify(buildWebsitePayload(cat, version))],
    );

    return true;
  } catch (err) {
    console.error(`Advert: couldn't keep the website listing of cat ${cat.id}.`, err.message);

    return false;
  }
}

// The listings kept for the website, newest approval first: [{ catId, advertId, status, payload, ... }].
export async function listWebsiteListings() {
  const { rows } = await query("select * from cat_website_listings order by approved_at desc");

  return rows.map((row) => ({
    catId: String(row.cat_id),
    advertId: String(row.advert_id),
    status: row.status,
    payload: row.payload,
    error: row.error,
    approvedAt: new Date(row.approved_at).toISOString(),
    publishedAt: row.published_at ? new Date(row.published_at).toISOString() : null,
  }));
}
