// Posting an approved advert to the website through the Wix API. NOT BUILT: Mia has not researched
// it yet (2 Dec 2026), so nothing calls this and nothing is posted. The advert is kept ready in
// cat_website_listings (adverts/website.js). When the Wix side is known, this function posts one
// listing (its `payload`) and the caller sets the listing's status to "published", or to "failed" with
// the error. Photos and videos are linked then, with fresh links of their Monday files
// (server/catFiles.js).
export class WebsiteNotConfiguredError extends Error {
  constructor() {
    super("Posting adverts to the website is not set up yet.");
  }
}

// eslint-disable-next-line no-unused-vars
export async function publishListing(listing) {
  throw new WebsiteNotConfiguredError();
}
