# IBKT Server

Small Express server the frontend talks to instead of calling Monday.com
directly. It holds the Monday API token server-side and does two things:

- Proxies every Monday GraphQL request (`POST /api/monday`), so the token is
  never shipped to the browser. A public GitHub Pages build has no way to
  keep a token secret otherwise - anyone can read a bundled JS file.
- Proxies file uploads (`POST /api/upload`) to Monday's `/v2/file` endpoint,
  which doesn't send CORS headers and so can't be called from a browser at
  all.
- Caches Monday query results in memory (`mondayCache.js`) for however long
  the `MONDAY_CACHE_TTL_SECONDS` App Settings row says (default 60s, read
  via `appSettings.js`), shared across every client hitting this server.
  Mutations bypass the cache. Cached reads are tagged with the boards they
  name, so a change clears only that board and the boards linked to it
  (`boardRelations.js`, derived from each board's `RELATIONS`); reads with
  no board (items/updates by id) and mutations that name no board clear
  conservatively. A caller can request a longer TTL for a specific query
  via `cacheTtlMs` in the request body (used for `getColumnSettings`,
  which rarely changes).
- Keeps Monday requests down (Monday's daily limit counts requests, not
  their size), in `mondayReads.js`:
  - the app groups the reads it makes within 10ms (typically a whole page
    load) and sends them to `POST /api/monday/batch` (up to 25 reads);
  - a read identical to one already on its way to Monday waits for that
    answer instead of making its own call (across all users);
  - the remaining reads of a batch are merged into ONE Monday request
    (variables renamed, top-level fields aliased, answer split back). If
    Monday rejects the merged request, each read is retried on its own.
  - Activity Log entries are buffered and written together every 10s (one
    request of aliased `create_item`s, up to 25 per request); a normal stop
    (SIGTERM/SIGINT) flushes them first, a crash loses what's buffered.
  - App Settings are re-read at most every 10 minutes (saves through the app
    apply at once); simultaneous reloads share one call.
- Health and keep-alive (`serverHealth.js`, no Monday calls): `GET
  /api/health` is public and answers `{ "ok": true }`. On Render
  (`RENDER_EXTERNAL_URL`, set automatically; `KEEP_ALIVE_URL` overrides it)
  the server calls its own public `/api/health` every 10 minutes so the free
  plan doesn't put it to sleep; locally it's off. It can't wake itself once
  asleep - the next visit or deploy does. `GET /api/admin/server-health`
  (Admin) returns uptime, start time, the self-ping's last result and
  memory, shown on App Settings.
- Tracks today's Monday usage (`mondayUsage.js`, `mondayUsageSync.js`): on
  start it reads Monday's daily limit and today's official usage once, then
  adds every call it makes (per UTC day, also saved to `.monday-usage.json`).
  Admins get it on every response (`X-Monday-Usage: used/limit`, plus
  `X-Monday-Blocked-For` seconds while Monday returns 429); App Settings
  shows it always, the sidebar for Super Admins in every environment.
- Respects Monday's rate limit (`mondayRateLimit.js`): every Monday call goes
  through `mondayFetch`. On a 429 it pauses all Monday calls until Monday's
  `Retry-After`, failing fast meanwhile; `/api/monday` and `/api/upload`
  answer 429 with a readable message ("Monday's API limit has been reached.
  Try again in about 5 hours."). The startup user load retries with backoff
  instead of every 30s.

## Database mirror (Supabase trial, `database/`)

Monday stays the source of truth; a Supabase Postgres database keeps a copy
of the data (not files) so we can see how much space and how many requests
a database would need. Optional: without `DATABASE_URL` nothing changes.

- `DATABASE_URL` in `.env` (and on Render): Supabase **pooler** connection
  string (user `postgres.<ref>`, host `…pooler.supabase.com`). Keep the
  password letters and numbers only.
- Structure = Monday's: one table per board, one column per Monday column
  (snake_case titles), mapped in `monday_columns`; Communications threads go
  to `communications`. Files, mirror columns and subitems aren't copied, nor
  the Users password hash / login and reset tokens. Row-level security is
  on, so only this server's connection can read the tables.
- `node scripts/databaseSchema.js` creates / updates the tables from Monday's
  live column lists (1 Monday call; re-run after adding Monday columns).
- `node scripts/databaseBackfill.js` copies the current data once (1 Monday
  call for all boards; re-runnable, rows are upserted).
- Live: every mutation Monday accepts is replayed onto the database from the
  request itself (`database/mirror.js`, hooked into `mondayFetch`) - no extra
  Monday calls, covers every server write. Failures are only logged.
- `GET /api/admin/database-health` (Admin) - size vs 500 MB, rows/space per
  table, queries today, mirror status - shown on App Settings.
- `GET /api/admin/database-tables/:table/rows?limit=&offset=` (Admin) - a
  page of a table's rows, newest first, opened by clicking a table on the
  Database card (`database/tableRows.js`). Password hash and login / reset
  token columns (and anything named like a password, token or secret) are
  never sent.
- Full detail (database-first plan, `docs/database-migration-plan.md`):
  companion columns keep what Monday needs back (`<date>_time`,
  `<country>_code`, `<phone>_country`, `<email>_text`); status/dropdown
  options are in `column_options`. `mondaySchema.js` converts both ways.
  The schema script saves Monday's column list in `.cache/` (git-ignored),
  so re-runs need no Monday call; `--refresh` reads Monday again.
- Store and endpoints (not used by any page yet): `database/boardStore.js`
  reads/writes any board and queues each change for Monday in
  `monday_outbox`, in the same transaction. `/api/data/<board>` (list, get,
  create, update, delete; Admin-only) answers only for boards listed in
  `DATABASE_BOARDS` (comma-separated, per server, empty by default).
- Nightly sync to Monday (`database/sync.js`): sends `monday_outbox` to
  Monday - changes merged per item, 20 per request, marked sent only when
  Monday confirms, up to 5 tries (then "failed" and one admin
  notification), deleted records archived. One run at a time across
  servers (`sync_lock`); a missed night is caught up on start. Its own
  requests carry `# ibkt-sync` so the mirror doesn't copy them back.
  - `SYNC_ENABLED=true` turns the schedule on (set it on Render only, so
    local servers don't also run it); `SYNC_TIME_UTC` (default `00:30`);
    `SYNC_MAX_CALLS` Monday calls per run (default 50).
  - New records: the Monday item is created at once (1 call) with a key in
    its "DB ID" column (`pending_creations`), so an interrupted creation is
    found by the next sync instead of duplicated. The columns were added by
    `node scripts/createDbIdColumns.js` (done; re-running costs nothing).
  - `GET /api/admin/sync` (status, failures) and `POST /api/admin/sync/run`
    (Admin) - the Monday Sync card on App Settings.
- The server's own boards (Phase 3), each behind `DATABASE_BOARDS`
  (`database/switches.js`); switched off they still use Monday:
  - `app_settings`: `GET /api/settings` (signed in, from memory) and
    `POST /api/admin/settings` `{ key, value, name?, description? }`
    (Admins; logged).
  - `notifications`: same `/api/notifications` endpoints; ids are the
    record key (a UUID) so they survive the sync.
  - `activity_log`: entries saved at once (no 10-second batch);
    `GET /api/activity` (signed in; `?boardId=&itemId=` for one item).
  - New rows on these boards get a temporary negative id and no Monday
    call (`createLocalItem`); the sync creates their Monday items.
  - With any board switched on, old values and item names for the log
    come from the database copy (`isCopyTrusted`), not Monday.
  - The generic `/api/monday` route refuses changes to switched-on boards,
    and App Settings changes from non-Admins.
  - Switch on only after a fresh full copy, and on both servers together.
    `scripts/databaseBackfill.js` skips switched-on boards (the database
    is their store).
- Pages, board by board (Phase 4). The app asks `GET /api/database-boards`
  (signed in) once per page load and uses the board's endpoints when it's
  on, Monday otherwise.
  - `tasks` (`tasks.js`, `database/tasksStore.js`): `GET /api/tasks`,
    `/api/tasks/title-options`, `/api/tasks/:id`, `POST /api/tasks`
    (1 Monday call: the item; `catId` and/or `applicationId`, at least
    one, for Linked Cat / Linked Adoption), `POST /api/tasks/:id`
    (changes). Owner notifications link to the cat's Tasks tab, else the
    application's. Logs
    changes with old values and notifies owners; hand-over on suspend
    uses the database too.
  - The other boards follow the same pattern: one module per board, with
    its fields declared once (`database/boardRecords.js` turns rows into the
    records the app's mappers made from Monday, checks and saves changes,
    logs old and new values): `cats.js` (`/api/cats`, options, bonded),
    `applications.js` (`/api/applications`; Case Owner stays in
    `caseOwner.js`), `readOnlyBoards.js` (`/api/travel`,
    `/api/post-adoption`, `/api/rescuers`), `users.js` (`/api/users/names`,
    `/api/admin/users`), and `communications.js` (threads and posts; new
    messages reach Monday at the sync). Sign-in, the account state and the
    Account page use `database/usersStore.js` when Users is on; Monday's
    Users webhooks are then ignored.
  - Two-way links (`LINK_PAIRS` in `mondaySchema.js`, e.g. an application's
    Linked Cat and the cat's Linked Adopter): the store keeps the other side
    in step in the database; only the changed side is sent to Monday.
  - Files stay on Monday. Each file column has a read-only copy (names,
    asset ids, links); after an upload (`/api/upload`) or a file delete the
    column is read back from Monday (1 call, `database/fileCopies.js`).
  - Passwords and tokens are stored (and synced to Monday, as chosen) but
    never returned by any endpoint (`SECRET_COLUMN_IDS`).
  - The generic `/api/monday` and `/api/monday/batch` routes refuse reads
    and writes naming a switched-on board (file changes excepted).

## Roles (`src/constants/roles.js`)

`ROLES.SUPER_ADMIN` ("Super Admin") is Admin-and-more: it satisfies every
check that currently accepts Admin (`isAdminRole(role)` for a single-role
comparison, `roleSatisfies(requiredRoles, role)` for an array or a
configurable App Settings role list - Super Admin passes whenever the list
includes Admin, even if "Super Admin" itself isn't in it), plus two pages
a regular Admin can't see at all - App Settings and Client Review are
gated `roles: ["Super Admin"]`, which `roleSatisfies` does **not** widen
for a plain Admin (only the reverse: Super Admin satisfies an
`["Admin"]` gate). The sidebar's API usage counters are Super-Admin-only
the same way (`isSuperAdmin` from `useAuth`, not `isAdmin`), in every
environment, not just development. Only ever applied to the two accounts in `SUPER_ADMIN_EMAILS`
(`billkifonidis@gmail.com`, `support@ittybittykittytails.co.uk`), set
directly on Monday by `scripts/seedSuperAdmins.js` - never selectable in
the Users page role picker, never assignable through
`POST /api/admin/users/:id` (refused there for every account). Those two
accounts are fully protected on the Users page for every viewer, including
each other: no role or status change goes through
(`server/users.js`, `server/userAdmin.js`, mirrored client-side in
`src/pages/Users/Users.jsx`).

## Monday proxy rules (`mondayProxyGuard.js`)

Every board is kept in the database, so `/api/monday` and
`/api/monday/batch` are only a fallback. Besides refusing requests that
name a database board, they refuse any request naming the **id of an item**
kept in the database (so `items(ids: ...)` and links can't reach, e.g., a
Users item), any request naming a password / token column, and file
changes that ask for anything back but ids. Those columns are also blanked
in every proxy answer.

`POST /api/applications/:id` is for Admins and the application's Case
Owner, except a change of only `linkedCatIds` / `matchConfidence` (the
Matching page, used by every Volunteer).

## Case Owner (`caseOwner.js`)

An application's Case Owner (a relation to the Users board) can only be
changed through these endpoints - `/api/monday` refuses any mutation that
mentions the column - so the rules below can't be bypassed:

- `GET /api/users/assignable` - users that can be picked: Active accounts
  whose role is in the `CASE_OWNER_ROLES` App Setting. Returns only
  `id`, `name`, `role`. Callers must be allowed to assign (below).
- `POST /api/applications/:id/case-owner` with `{ "userId": "<id>" | null }`
  - caller's role must be in `CASE_OWNER_ASSIGNER_ROLES`; the user must be
  assignable. Logged to the Activity Log.

Both settings default (see `src/constants/settingDefinitions.js`) to all
roles / Admin only when their App Settings row is missing.

One-off migration of the old free-text column ("Case Owner (Legacy)"):

```
npm run migrate:case-owners            # dry run: report only
npm run migrate:case-owners -- --apply # write the matched rows
```

## Review items (`reviewItems/`)

A standing punch-list for client calls: questions to put to the client,
things to flag to them, and internal to-dos, each with a place to record
the answer (`review_items` table, app-only). Admin-only on the server
(`requireAdmin`, which Super Admin also satisfies); the page itself
(`src/pages/ReviewItems`) is further restricted in the frontend to
Super Admin (`src/routes/AppRoutes.jsx`, `roles: ["Super Admin"]`, same as
App Settings) - not re-checked here, so any other Admin account could
still reach the API directly. All three sections, including
"Internal / to do", are visible to every Super Admin.

- `GET /api/review-items` - every item.
- `POST /api/review-items` - `{ category: "question" | "flag" | "internal", title, detail? }`.
- `POST /api/review-items/:id` - any of `{ category, title, detail, status, answer }`.
  Answering a still-open item marks it "answered" unless `status` is given
  explicitly; clearing the answer on an "answered" item reopens it.
- `DELETE /api/review-items/:id`.

`node scripts/seedReviewItems.js` added the first batch (2026-10-04); safe
to re-run (titles already present are skipped).

## Assigned Volunteer (`assignedVolunteer.js`)

An application's Assigned Volunteer is a relation to the Users board
(`board_relation_mm7pz26f`, created by `scripts/createAssignedVolunteerColumn.js`;
the old text column is kept as "Assigned Volunteer (old)"). It changes only
through these endpoints: the generic `POST /api/applications/:id` and
`/api/monday` refuse it.

- `GET /api/applications/:id/volunteer-options` - Active users with the
  Volunteer role (`id`, `name`, `role`).
- `POST /api/applications/:id/assigned-volunteer` with `{ "userId": "<id>" | null }`
  - the user must be an Active Volunteer. Logged to the Activity Log; the
  volunteer gets a "Volunteer Assigned" / "Volunteer Unassigned" bell
  notification.

Both are for Admins and the application's Case Owner (`applicationAccess.js`).

## Account state and user administration

`requireAuth` checks every request against each account's **live** Status and
Role, held in memory (`accountState.js`) - so a suspension or role change
applies on the next request, without asking Monday each time. The memory is
filled by one Users-board read at startup and kept current by:

- this server's own writes (`POST /api/admin/users/:id/status`, role changes
  proxied through `/api/monday`);
- Monday webhooks for edits made directly on the board (`webhooks.js`).

Admin endpoints (`userAdmin.js`):

- `GET /api/admin/users/:id/open-work` - the user's open cases (any stage
  but Rejected/Archived/Completed) and open tasks (New/In Progress/Waiting).
- `POST /api/admin/users/:id/status` with `{ "status": "..." }` - Suspend and
  Archive first reassign that open work to the acting Admin (each move is
  activity-logged); you can't change your own status. `/api/monday` refuses
  direct writes to Account Status so this can't be skipped. **Blocked** is a
  temporary lock: like Suspended the user is signed out and can't sign in
  (anything but Active is refused), but their open work stays with them;
  Unblock sets Active again. The label was added by the app - the first
  Block creates it on Monday (`create_labels_if_missing`).

Signed-in tabs hold `GET /api/session/events` open (server-sent events,
auth in the header). Every change applied to the account state is pushed
to that user's tabs straight away (`sessionEvents.js`), so a role change or
suspension takes effect without them clicking anything; a heartbeat every
25s keeps proxies from closing the stream, and the app reconnects on drops.

Webhooks need a **public** URL (Monday can't reach localhost). Once deployed,
set `MONDAY_WEBHOOK_SECRET` and run once:

```
npm run register:users-webhooks -- https://your-public-server.example.com
```

Until then, edits made directly on Monday are picked up at the next restart.

## Jotform submissions (`jotform/`)

The client's forms stay in Jotform (which keeps sending its own emails);
the server receives their submissions. Research, form ids and fields:
`docs/jotform-research.md`.

- Webhook: `POST /api/webhooks/jotform/<JOTFORM_WEBHOOK_SECRET>`, added per
  form in Jotform (Form > Settings > Integrations > WebHooks) with the
  Render URL, e.g. `https://ibkt-frontend-server.onrender.com/api/webhooks/jotform/<secret>`.
  A wrong secret gets a 404. The server answers at once, then fetches the
  submission from the Jotform API by id (so a forged request changes
  nothing) and saves it in `jotform_submissions`.
- Needs `JOTFORM_API_KEY` (Read Access), `JOTFORM_WEBHOOK_SECRET` and
  `DATABASE_URL`. The table comes from `node scripts/databaseSchema.js`.
- `jotform/forms.js` says what each form is for. Adoption forms wait as
  `received` until their handlers exist (creating / updating
  applications); foster and cat forms are kept as `log_only`.
- Handlers so far: **Pre-Adoption Form** (`handlers/preAdoption.js`,
  creates the application; `docs/jotform-pre-adoption-import.md`) and
  **Adoption Form and References** (`adoptionReferences/`, applies every
  answer to the applicant's application, one column each, plus summary
  lines and ID files; found by the Send Adoption Form link's hidden id,
  then email, then name; no match = `unmatched` + Admin bell;
  `docs/jotform-adoption-form-import.md`). Its columns come from
  `scripts/createAdoptionFormColumns.js [--apply]`. An Adoption Form also
  moves a New application to Active (the applicant passed Jotform's
  screening approvals).
- Older submissions: `scripts/importJotformSubmissions.js [--apply]`
  (dry run by default) imports Pre-Adoption Forms of the last 6 weeks and
  Adoption Forms of the last 6 months (with their applicants' Pre-Adoption
  Forms) through the same path, without unmatched bells;
  `docs/jotform-backfill.md`.
- Also handled (docs/jotform-step3.md): **UAE Adoption Form & Agreement** (`uae/`, same machinery as the UK/US form in `secondStage/`; signed = Signed Contract Received, Payment Required AED), **Reference Check - IBKT** (`referenceCheck/`, answers in `reference_checks`, `GET /api/applications/:id/reference-checks`; matched by the referee's email, then candidate name) and the **Pet Adoption Contract** England & Wales / Scotland (`contract/`; issued: Final Contract Sent, GBP / Pending, fee, cat by microchip, -> Approved; signed: Signed Contract Received).
- Safety net (`poll.js`): every 30 minutes, submissions created or edited in the last 48 hours that the app hasn't stored (or stored before their answers changed) are received as if the webhook had arrived.
- The same submission arriving twice is saved once; an edited one (a
  contract being signed) is handled again with the new answers.
- Every request with the right secret is first stored as it arrived in
  `jotform_webhook_events` (the full payload, `rawRequest` as JSON), then
  marked `saved`, `ignored` or `failed` with the reason, so a failed save
  can be reviewed (App Settings > Database > the table) and replayed from
  the payload. `received` with no finish time = the server stopped mid-way.
  Nothing is retried automatically yet; every submission also stays in
  Jotform.

## Notifications (`notifications.js`) and Communications (`communications.js`)

In-app notifications are rows on the Monday **Notifications** board
(`src/constants/boards/notifications.js`, created once with
`node scripts/createNotificationsBoard.js <workspaceId>`). They are created
here when, through this server:

- a task is created with an owner, or its Owner changes (detected on the
  `/api/monday` proxy): the new owner gets "assigned", the old one "taken off";
- a Case Owner changes (`POST /api/applications/:id/case-owner`), same rule;
- someone is @mentioned in a Communications post.

Nobody is notified about their own action, and only Active accounts are.
Each new notification is pushed to the recipient's open tabs over
`/api/session/events` (event `notification`). Changes made directly on
Monday don't notify.

- `GET /api/notifications` - your latest 30 (newest first) and unread count.
- `POST /api/notifications/:id/read` - mark one of yours read.
- `POST /api/notifications/read-all` - mark all of yours read.

`/api/monday` refuses any request naming the Notifications board, so people
only see their own (best-effort, like the other board guards).

Communications posts go through `POST /api/communications/:boardId/:itemId`
with `{ "text": "..." }`, for boards listed in
`src/constants/communicationBoards.js` (Cats and Active Applications). Reading
(`GET /api/communications/:boardId/:itemId`) and posting follow the item's
page: any signed-in user on a cat, only Admins and the Case Owner on an
application (`403` otherwise; `THREAD_ACCESS` in `communications.js`). A
board added after its items were already kept in the database gets its
existing Monday updates with `node scripts/databaseCopyCommunications.js
<table>` (the backfill skips database boards). The server adds the
"[Author - Role]" prefix from the session, keeps only mentions of Active
accounts (tokens `@[Name](userId)`, see `src/utils/mentions.js`) and
notifies them. `GET /api/users/mentionable` lists the Active accounts
(id, name, role) for the @ picker, from memory. `GET
/api/users/:id/profile-card` returns one account's name, role, status, email
and phone for the card shown when an @mention is clicked - any signed-in user
may read it (agreed), and it's served from memory only (no Monday call;
unknown ids are 404). The in-memory email/phone stay current for changes made
through the app; edits made directly on Monday apply at the next restart.

## Contracts (`contracts.js`)

An application's contract files (the Contracts tab). The files stay in the
application's **Contract File** column on Monday; the `file_uploads` table
(created by `scripts/databaseSchema.js`) keeps who really uploaded each one
(name and role), when, its size and type, a document type (`DRAFT`,
`FINAL`, `SIGNED`, `OTHER`, see `src/constants/contractDocumentTypes.js`)
and an optional note. Monday itself only ever sees the service account.
Files added directly on Monday show Monday's own uploader and time.

- `GET /api/applications/:id/contracts` - the files, newest first.
- `POST /api/applications/:id/contracts` - multipart `file` (20MB max),
  `documentType`, `note` (500 characters max). A Draft / Final / Signed
  file sets Draft Contract Generated / Final Contract Sent / Signed
  Contract Received to "Yes" (logged); answers `{ contract, statusChanges }`.
- `DELETE /api/applications/:id/contracts/:assetId` - statuses stay as they are.

Only Admins and the application's Case Owner may use them
(`applicationAccess.js`, shared with Communications). `/api/upload` and
`/api/monday` refuse the Contract File column so this can't be skipped.

## Send Adoption Form (`adoptionForm/`)

The pre-filled link to the second-stage Jotform form: **UAE Adoption Form
& Agreement** when the application's country is the UAE, else **Adoption
Form and References** (forms and pre-fill field names in
`src/constants/forms/adoptionForms.js`). The app sends no email yet: the
volunteer copies the link or opens it in their email app, and the app
records each send in `adoption_form_invites` (created by
`scripts/databaseSchema.js`; app-only, never sent to Monday) and on the
Activity tab. See `docs/send-adoption-form.md`.

- `GET /api/applications/:id/adoption-form` - `{ suggested, forms, canSend,
  blockedReason, invites }`.
- `POST /api/applications/:id/adoption-form/sends` - `{ formKey: "standard" |
  "uae", method: "copy_link" | "email_client" }`; 409 unless the
  application is Active Application. Answers `{ invite }`.

Only Admins and the application's Case Owner (`applicationAccess.js`).

## Post-adoption (`postAdoption/`)

An application's post-adoption record (the Post Adoption tab). The rules
live once in `postAdoption/rules.js` (pure functions); `store.js` picks the
storage: `databaseStore.js` when `post_adoption` is in `DATABASE_BOARDS`,
else `mondayStore.js`. Both read and write the same fields
(`postAdoption/fields.js`), so the browser always calls these routes and
has no Monday branch for this tab.

- `GET /api/applications/:id/post-adoption` - `{ record | null, photos }`.
- `GET /api/applications/:id/post-adoption/owner-options` - active Admins
  and the application's Case Owner.
- `POST /api/applications/:id/post-adoption` - start: `{ adoptionDate,
  arrivalDate? }`. Creates the record linked to the application and its
  cat (1 Monday call), status Active, 9 check-ins Not Due with due dates.
- `POST /api/applications/:id/post-adoption/:recordId` - changes; answers
  the saved record.
- `POST|DELETE .../:recordId/photos[/:assetId]` - Photos / Videos Received,
  with uploader details (`itemFiles.js`, shared with Contracts).

Rules: due dates count from the Arrival Date, else the Adoption Date (24h,
72h, weeks 1-4, 3 and 6 months, 1 year; month ends clamp); when that date
changes only check-ins still Not Due move. A check-in marked Sent sets Last
Check-In Sent to today and adds 1 to Chase Count; Received sets Last
Response Received. All Required Check-Ins Complete follows whether all 9
are Received. Values sent explicitly win over the rules.

The owner (a link to Users, `scripts/createPostAdoptionOwnerColumn.js`;
the old text column is kept as "Post-Adoption Owner (old)") must be an
active Admin or the Case Owner, and is notified when made owner or taken
off. Escalation Required set to Urgent notifies the Case Owner and every
Admin. Only Admins and the Case Owner may use these routes; `/api/upload`
and `/api/monday` refuse the photos column.

## Screening (`screening/`) and AI reviews (`aiReview/`)

The application's Screening tab: Call 1, the home video, Call 2. Uploaded
call transcripts go to the Monday file columns "Call 1 Transcript" / "Call 2
Transcript" (`scripts/createCallTranscriptColumns.js`) and the video to
Video, each with uploader details (`itemFiles.js`); pasted transcripts are
kept only in the database (`call_transcripts`). `/api/upload` and
`/api/monday` refuse these columns.

- `GET /api/applications/:id/screening`; `POST|DELETE
  .../screening/calls/:call/files[/:assetId]`, `POST|DELETE
  .../screening/calls/:call/texts[/:textId]` (`{ text }`, up to 300,000
  characters; the JSON body limit is 2 MB for this), `POST|DELETE
  .../screening/video[/:assetId]`.

AI reviews make a **draft** that someone accepts whole (saved into the
application like any change: logged, sent to Monday) or discards. Kinds and
fields: `src/constants/aiReviews.js` - the form review (from the form
answers) and the Call 1 / Call 2 reviews (from that call's transcripts).
Every run is kept in `ai_runs` with its input and output; a new run
replaces an open draft. The AI fields are written only by accepting a
draft (`/api/applications/:id` keeps them read-only).

- `GET /api/applications/:id/ai` - `{ provider, available, mock, draft, runs }`.
- `POST .../ai/reviews` `{ kind }`, `GET .../ai/reviews/:runId`,
  `POST .../ai/reviews/:runId/accept`, `POST .../ai/reviews/:runId/discard`.

The provider is chosen by `AI_PROVIDER` (`aiReview/provider.js`):

- `claude` (or `anthropic`, `aiReview/claudeProvider.js`) asks Claude. It needs
  `ANTHROPIC_API_KEY` (shared with the adverts), and optionally
  `AI_REVIEW_MODEL` (default `claude-sonnet-5-5`) and `AI_REVIEW_MAX_PER_DAY`
  (default 100, counted from `ai_runs`). It sends the form answers and the
  call notes with the applicant's name, email addresses, phone numbers and
  web addresses taken out, and the team's standard questions
  (`aiReview/standardQuestions.md`, read on each run, Mia can replace the
  list). It never sends ID documents, addresses or the microchip number.
  Uploaded transcripts are read only as plain text (txt, md, vtt, srt, csv);
  any other file is not sent, and the review says it was not read. Names of
  other people in the notes (for example a spouse) are sent as typed.
- `mock` (the default) gives clearly marked sample text from simple rules,
  nothing sent anywhere.

A provider is one module with `review({ kind, fields, inputs })`; its answer
is always checked against the kind's fields (status labels, 0-100 risk score) before
it becomes a draft. Screening and AI reviews are Admin / Case Owner only.

## Application flow (`applicationFlow.js`, `applicantFlow/`, `applicantLinks/`)

The adopter journey of Mia's brief (30 Nov 2026), described in docs/application-flow.md. Routes:

- `POST /api/applications/:id` refuses an Approve unless the user is a Super Admin, the application is Active, a cat is matched and References Submitted is Yes (`approvalRefusal` in `applications.js`).
- `POST /api/applications/:id/withdraw` `{ reason }` (Admin / Case Owner) archives the application, frees its cat and keeps the reason in `application_withdrawals`. `GET /api/applications/withdrawals` answers every reason to an Admin and only the owned applications to a Volunteer. `GET /api/applications/briefs` (Admin) answers the newest brief for Mia of each application.
- `GET /api/applications/:id/id-documents` (Admin only) answers short-lived links of the ID documents. The Monday proxy blanks that column everywhere else.
- `GET|POST /api/applications/:id/applicant-emails` (Admin / Case Owner) lists and sends the emails to the applicant (booking, video, second form, more information, update, decline, adopted elsewhere, fostering). `POST .../referee-requests` `{ slot }` sends a referee request. `GET .../form2-answers` and `GET .../match-view` (Admin / Case Owner) answer the Form 2 answers and the match view with the Call 2 pack. `POST .../match-shortlist` (Admin / Case Owner) asks Claude for up to 3 cats.
- Pages opened from an emailed link, no sign-in, the code in the address is the credential (only its SHA-256 hash is stored in `applicant_links`): `GET|POST /api/public/home-video/:code` (multipart, 250 MB, written to a temporary file and deleted), `GET|POST /api/public/form2/:code` (the UK or the UAE version, from the applicant's country) and `GET|POST /api/public/reference/:code`. Form 1 is the public form `apply` of `/api/public/forms/:formKey`.
- A background job (`applicantFlow/chase.js`, with the other jobs, `BACKGROUND_JOBS`) reminds an applicant, a referee, an adopter who has not signed the final contract or a foster who has not filled in the going-home list every 3 days, up to 3 times, then notifies the Case Owner and the Super Admins (and emails the Rescue Partner of a foster who did not answer).

The going-home side of an adopted cat (`goingHome/`, docs/going-home.md): `GET /api/rescuer-portal/cats/:id/going-home` and `POST .../crate`, `.../list`, `.../send-to-foster`, `.../confirm` for the Rescue Partner of that cat (a cat that is not yet adopted answers 404); `GET|POST /api/public/going-home/:code` for the foster (a code in the address, hash only, like the other emailed links); `GET /api/applications/:id/going-home` and `POST .../:catId/list`, `.../send`, `.../remind` for Admins and the Case Owner. The reminders job (`goingHome/reminders.js`) runs every 6 hours with the other jobs.

Flights (`flights/`, docs/flights.md): Admin routes under `/api/flights` (list, create, change, add or remove cats, send the date, send the collection forms, send the flight day emails, change the status, export the agent's CSV), `GET /api/applications/:id/flight` for the Travel tab, `GET /api/rescuer-portal/cats/:id/flight` and `POST .../flight/step` for the Rescue Partner, and the public `GET|POST /api/public/flight-date|collection|drop-off/:code` (code in the address, hash only). The reminders job (`flights/reminders.js`) runs every 6 hours.

The adoption contract (`contracts/`, docs/contracts.md): `GET /api/applications/:id/adoption-contract` and `POST .../preview`, `.../draft`, `.../final` for Admins and the Case Owner; `GET|POST /api/public/contract/:code` for the adopter to read and sign the final contract (a code in the address, hash only). A job (`contracts/paymentReminders.js`, with the other jobs) notifies the Case Owner and the Super Admins when a signed contract's fee is still Pending (3 days after signing, or after the flight is Completed, then every 7 days, at most 3). Settings: `CONTRACT_BANK_NAME`, `CONTRACT_BANK_ACCOUNT_NAME`, `CONTRACT_BANK_ACCOUNT_NUMBER` and `CONTRACT_BANK_SORT_CODE` (required, financial data, never in the repository), and optionally `CONTRACT_AGENCY_EMAIL`, `CONTRACT_AGENCY_PHONE` and `CONTRACT_AGENCY_ADDRESS`.

Emails come from the shared IBKT address with the sender's first name (`mail/applicantEmails.js`). An address gets at most 6 of them a day. Settings: `APP_BASE_URL` (every link is built from it), `IBKT_BOOKING_URL` (the Call 1 booking page) and `AI_PROVIDER=claude`.

## Own account (`account.js`)

Behind the app's Account page (`/account`, Profile and Settings tabs). Every
route acts on the signed-in user's own Users-board row (the id comes from
the session token, never the request), so non-Admins can edit themselves
even though `/api/monday` refuses their Users-board mutations.

- `GET /api/account` - your name, email, phone, role, status, email
  verified, latest sign-in and saved preferences.
- `POST /api/account/profile` with `{ firstName, lastName, phone: { number,
  country } }` - `number` is national (no country code), `country` an ISO
  code from `src/constants/countries.js`; an empty number clears the phone.
- `POST /api/account/email` with `{ newEmail, currentPassword }` - must not
  belong to another account; the new address is marked Email Verified = No
  (no email can be sent to confirm it).
- `POST /api/account/password` with `{ currentPassword, newPassword }` (8+
  characters). Signs out every other session (see "Signing out after a
  password change") and returns `{ ok, token }`: this session re-issued for
  the new password, same sign-in and expiry times.
- `POST /api/account/preferences` with `{ preferences }` - replaces the
  saved set; only keys/values known to `src/constants/preferences.js` are
  kept. Needs the Users board **Preferences** column (long text), created
  once with `npm run create:users-preferences-column`; `503` until
  `USERS.COLUMNS.PREFERENCES` is set.

Wrong current passwords count toward the same per-account lockout as
`/api/login` (`loginLockout.js`) and answer `400`, never `401` (which the app
treats as an expired session). Profile and email changes re-issue the session
token with the same sign-in and expiry times, so the name in Activity Log
entries stays current without extending the session. `/api/login` also
returns the saved `preferences`.

## Password reset (`passwordReset/`)

"Forgot password?" on the login page. Since 2026-11-30 the reset link is sent
through Mailgun like the other emails (`sender.js` uses `ibktEmail`): from
"Itty Bitty Kitty Tails", with the IBKT signature, filed on the Activity Log
and the email log. The link goes to `/reset-password?code=...` for staff,
`/rescuer/set-password` for a Rescuer and `/foster/set-password` for a Foster.
It needs Mailgun and `APP_BASE_URL` to be set. The old hidden Jotform form is no
longer used, so `JOTFORM_RESET_FORM_ID` can be removed.

- `POST /api/password-reset/request` with `{ email }` - always `{ ok: true }`
  (whether or not the email has an account), and the work happens after the
  answer so its timing doesn't tell either. Only **Active** accounts get an
  email, at most one per 15 minutes: a new one is only sent once the
  previous code has expired. `503` when Mailgun or `APP_BASE_URL` is not set.
- `POST /api/password-reset/confirm` with `{ code, newPassword }` (8+
  characters) - sets the password, removes the code (single use), clears the
  login lockout, signs the account out everywhere and logs a "Password
  Reset" activity. Invalid, used or expired codes answer `400`.

The Users board's **Password Reset Token** keeps `<sha256 of code>.<expiry
ms>` (never the code itself); **Password Reset Expiry** shows the same
expiry in UTC for people reading the board. A failed send is logged as
"Password reset: request failed." and the unsent code is cleared so the person
can ask again straight away.

## Signing out after a password change (`passwordStamp.js`)

Sessions are stateless tokens, so nothing lists them to revoke. Instead every
token carries `pwd`, a 16-character HMAC (keyed with `JWT_SECRET`) of the
account's password hash, and the live account state (`accountState.js`)
keeps the current one. `requireAuth` refuses a token whose `pwd` no longer
matches with `401` and code `PASSWORD_CHANGED`; the app shows "Your password
was changed" on the login page. Nothing extra is stored: the stamp comes from
the hash, so it survives restarts.

- `recordPasswordChange()` (auth.js) runs after every password write: reset
  link and Admin "Set Password" sign the account out everywhere; the Account
  page keeps the session that made the change (by its `iat`) and re-issues
  its token.
- Open tabs are told at once: the session stream sends `session-ended` with
  `{ code: "PASSWORD_CHANGED" }` and closes (`endPasswordChangedSessions`).
- Tokens from before `pwd` existed carry no stamp and stay valid until they
  expire.
- Each sign-in re-reads the hash and refreshes the stamp in memory, so a
  password edited outside the app doesn't refuse the new session.

## Monday API version (`mondayApiVersion.js`, `mondayApiVersionCheck.js`)

Every Monday request the server makes carries an `API-Version` header, so
Monday's quarterly releases never change behaviour unannounced. The version
is the **Monday API Version** App Setting (`MONDAY_API_VERSION`, e.g.
`2026-07`); until it loads, or if it's missing/invalid, the default in
`src/constants/mondayApiVersion.js` applies. Saving it on App Settings
applies it to the next request.

Once at startup and then daily, the server asks Monday for its version list
(one call) and compares the pinned version:

- **update due** - pinned version is in maintenance (a newer one is current);
- **deprecated** - urgent: Monday serves requests to it with another version.

In either case every Active Admin gets one bell notification per version and
status (read back from the Notifications board, so restarts don't resend it),
the Dashboard shows a banner to Admins, and App Settings shows the status next
to the setting. `GET /api/admin/monday-api-version` (Admin only) returns the
status. To update: read Monday's release notes for the new version, test, then
change the setting.

## Post-adoption reminders (`postAdoption/reminders.js`, `chaseStore.js`)

Design: `docs/post-adoption-reminders.md`. A daily check (3 minutes after the server starts, then every 24 hours, `startPostAdoptionReminders` in `index.js`) reminds the record's owner when a check-in is due and when to chase again every 3 days, and stops chasing after 3 unanswered attempts (check-in No Response, Stop chasing on, Escalation Required Yes). Staff still contact the adopter themselves. State is in the app-only table `post_adoption_chase`.

- `POST /api/applications/:id/post-adoption/:recordId/chase` - `{ checkIn: "24h" | "72h" | "week1" ... }`: one more attempt on a Sent check-in; refused after 3 attempts. Answers `{ record, chase }`.
- `GET /api/applications/:id/post-adoption` and `POST .../:recordId` also answer `chase`: `{ [checkInKey]: { attempts, lastSentOn, reminders, lastRemindedOn, escalatedAt } }`.

## Testimonial requests (`postAdoption/testimonial*.js`)

Design: `docs/testimonial-requests.md`. Staff record that a testimonial was requested from the adopter, chase it and keep the text. The states are Not requested, Requested, Received, Declined and No response; the rules are in `testimonialRules.js`. The daily post-adoption check also reminds the owner every 3 days (3 requests at most, then No response, `testimonialReminders.js`). State is in the app-only table `post_adoption_testimonial`.

- `POST /api/applications/:id/post-adoption/:recordId/testimonial` - `{ action: "request" | "chase" | "receive" | "decline" | "update" | "reset", text?, mayPublish? }` -> `{ testimonial }` (null after a reset).
- `GET /api/applications/:id/post-adoption` also answers `testimonial`.

## Travel tab (`travel/`)

Design: `docs/travel-tab.md`. An application's travel record (the Travel tab on the application page), in database or Monday mode like post-adoption (`store.js` picks by `DATABASE_BOARDS`). Admins and the application's Case Owner only. The rules in `rules.js`: the crate weight is above 0 and kept with a unit (kg or lb, kg when none is given, cleared with the weight), and the arrival date is not before the travel date.

- `GET /api/applications/:id/travel` - `{ record | null }`.
- `POST /api/applications/:id/travel` - start: `{ travelDate? }` -> `{ record }` (status Planning, linked to the application and its cat); 409 when one exists.
- `POST /api/applications/:id/travel/:recordId` - changes to status, travelDate, arrivalDate, crateSize, crateWeight, weightUnit, flightNumber, departureAirport, arrivalAirport, travelNotes -> `{ record }`.
- `GET /api/cats/:id/travel` - the Travel tab of the cat page: `{ record | null, application: { id, name } | null }`, the record of the application the cat is matched to, with the same access rule (403 otherwise). `POST /api/cats/:id/travel/:recordId` changes it with the same rules.

## Foster onboarding (`fosterOnboarding/`, docs/foster-onboarding.md)

Phase 2 (2026-11-17), the same flow as the rescuer onboarding. Needs `fosters` in `DATABASE_BOARDS`.

- `POST /api/public/foster-applications` - public, `{ answers, website }`: the copy of the Foster Compliance form; bot trap, 5 per address per hour, always answers `{ ok }`.
- `GET /api/foster-applications[?status=]`, `GET /api/foster-applications/:id`, `POST /api/foster-applications/:id/approve`, `POST /api/foster-applications/:id/reject` `{ reason }` - Admins.
- `POST /api/admin/fosters` (Add Foster) and `POST /api/admin/fosters/:userId/resend-link` - Admins.
- Foster is a portal-only role: `POST /api/login` takes `portal: "rescuer" | "foster"` and each portal's page lets only its own role in; a foster is refused on staff routes with 403 `PORTAL_ONLY`.

## Foster profile review (`fosterPortal/review.js`, `mapping.js`, docs/foster-onboarding.md)

Phase 5 (2026-11-17). For staff (any role that can open the cat). Needs `fosters` in `DATABASE_BOARDS`.

- `GET /api/cats/:id/foster-profiles` - every profile sent for the cat, newest first, with the answers and the files (a waiting profile's files have links).
- `GET /api/cats/:id/foster-profiles/:profileId/proposal` - what Apply would change, `[{ key, label, kind, options?, current, proposed, defaultApply, tooLong }]`; 409 unless Pending.
- `POST /api/cats/:id/foster-profiles/:profileId/apply` - `{ fields: { key: value }, files: true | false }`: changes only the chosen cat fields (a text must fit 2000 characters, a select must be one of its options), copies the files into the cat's own columns and clears the pending column. Safe to repeat after a failure. Answers `{ ok, applied, files }`.
- `POST /api/cats/:id/foster-profiles/:profileId/reject` - `{ reason }`: the foster sees it and can send the profile again; their files stay.

## Foster portal (`fosterPortal/`, docs/foster-onboarding.md)

Phase 4 (2026-11-17). For a signed-in Foster only (the foster is found from their login; a cat that is not assigned to them answers 404). Needs `fosters` in `DATABASE_BOARDS`.

- `GET /api/foster-portal/cats` - their cats with the newest profile state. `GET /api/foster-portal/cats/:id` - one cat, the files sent so far and the newest profile.
- `POST /api/foster-portal/cats/:id/files` - multipart `{ kind: photos | videos | passport | vetReport, file }` to the cat's Foster Uploads (pending) column on Monday. `DELETE /api/foster-portal/cats/:id/files/:assetId`. Both are refused (409) while a profile is waiting for review.
- `POST /api/foster-portal/cats/:id/profile` - `{ answers }`: sends the Kitty Profile. 400 with `fields` for invalid answers or with the missing files named (at least 6 photos and 3 videos), 409 when one is already waiting. Saved in `foster_cat_profiles` as Pending; staff are notified.

## Foster of a cat (`cats.js`, docs/foster-onboarding.md)

Phase 3 (2026-11-17). `POST /api/cats/:id` also accepts `linkedFosterId` (an Active foster's id, or null to clear; 400 for an unknown or Inactive foster), and the cat answers `linkedFoster` (the name) and `linkedFosterId`. `GET /api/cats/foster-options` answers `[{ id, name, city }]`, the Active fosters by name. Both need `fosters` in `DATABASE_BOARDS`.

## Fosters board (docs/foster-onboarding.md)

Foster onboarding and the Foster portal are being built in phases. Phase 1 (2026-11-17) created the Fosters board on Monday and the Linked Foster columns on the Cats and Users boards (`scripts/createFostersBoard.js`), added the board to the database mirror (`database/mondaySchema.js`) and created the app table `foster_applications`. Add `fosters` to `DATABASE_BOARDS` to use it. Every app table must be listed in `scripts/databaseSchema.js`, which enables row-level security on each one.

## Cat Passport (`cats.js`)

Design: `docs/cat-passport.md`. The passport values of a cat are cat fields, edited in the Passport section of the Medical tab. `POST /api/cats/:id` now also accepts the dates `dateOfBirth`, `microchipImplantDate`, `firstTricat`, `boosterTricat`, `rabiesVaccination` and `lastDewormed` (YYYY-MM-DD, or null to clear) and the checkbox `passportComplete` (true or false), which the Adoption Ready check requires. Any staff role may set them. There is no public form: the Jotform Cat Passport form still exists and is only logged.

## Cat update check (`catUpdates/`)

Design: `docs/cat-update-check.md`. A cat Adoption Ready for 3 months gets its Update Requested flag set and the Admins and Volunteers are notified; someone records the news and the clock restarts. State is in the app-only table `cat_update_clock`. A daily check starts 2 minutes after the server starts (`startCatUpdateChecks` in `index.js`), and `changeCat` starts or ends a cat's clock when its status changes.

- `GET /api/cats/:id/update-clock` - `{ applies, flag, afterMonths, overdueAfterDays, readySince, dueAt, requestedAt, overdueAt, lastReceived }`; `applies` is false unless the cat is Adoption Ready.
- `POST /api/cats/:id/update-received` - `{ note? }` (at most 500 characters): restarts the clock, closes the request, sets the flag to Received. 400 for a cat that is not Adoption Ready.
- `POST /api/cats/:id` refuses `updateRequested`: only the check and Update received set it.

## Adoption Ready gate (`adoptionReadyGate.js`, `cats.js`)

Design: `docs/adoption-ready-gate.md`. A cat can be set to Adoption Ready only when `src/constants/catReadiness.js` finds nothing missing (profile, medical, passport, at least 6 photos and 3 videos).

- `GET /api/cats/:id/readiness` - `{ ready, problems: [{ key, group, label, detail? }] }`, from the cat's real values.
- `POST /api/cats/:id` with `{ status: "Adoption Ready" }` answers 409 `{ error, code: "NOT_READY", problems, canOverride }` when something is missing. An Admin can send `overrideReason` to set it anyway; the reason and what was missing go in the Activity Log. A cat already Adoption Ready, Reserved or Adopted is not checked, and neither are changes the server makes itself (Matching).

## Screening extra calls (`screening/`)

Design: `docs/screening-extra-calls.md`. An application's Screening tab has Call 1 and Call 2 on their own Monday columns, and any number (up to 20) of extra calls from Call 3 on. An extra call's date and summary are in the app-only table `application_calls`, its pasted transcripts in `call_transcripts`, and its transcript files in the Monday file column Additional Call Transcripts (each file's call is its `file_uploads.document_type`, `call-3`). Admins and the application's Case Owner only.

- `POST /api/applications/:id/screening/calls` - adds the next extra call.
- `POST /api/applications/:id/screening/calls/:call` - `{ date?, summary? }`, for an extra call.
- `DELETE /api/applications/:id/screening/calls/:call` - deletes an extra call with its files and pasted transcripts.
- `GET /api/applications/:id/screening` also answers `extraCalls`. The file and text routes under `/calls/:call` accept any existing call.
- `POST /api/applications/:id/ai/reviews` accepts `{ kind: "call_<n>_review" }` for an extra call; accepting it saves the AI's `callSummary` to that call.

## Public forms (`publicForms/`)

Design: `docs/public-forms.md`. The app's own copies of four Jotform forms (Pre-Adoption, Adoption Form and References, UAE Adoption Form & Agreement, Reference Check), open to anyone with the link. A submission is checked against the same form definition the page draws (`src/constants/forms/publicForms.js`), converted to the answer shape of a Jotform submission (`toJotformAnswers.js`), stored in `jotform_submissions` (id `app-<uuid>`, `received_via` `app`) and applied by the form's existing handler in `jotform/`, so the application ends up the same as with Jotform.

- `POST /api/public/forms/:formKey` - `{ answers, applicationId?, website }`; no sign-in; bot trap field, 10 per address per hour (kept in memory, so it starts again at a restart). Answers `{ ok: true }` once the submission is saved; the handler then runs in the background, and anything it did not finish is handled again at the next server start (`processWaitingSubmissions`). No matching application still answers ok: the Admins get an unmatched notification.
- `POST /api/public/form-uploads` - one file (multipart field `file`), at most 10 MB, Jotform's type list without `html`; 60 per address per hour. Files wait in the server's temporary folder (`uploadStore.js`) under an `ibkt-upload:<uuid>` token, are copied into the application's file column by `jotform/uploads.js` and then deleted; an unused file is deleted after 48 hours.

## Rescuer onboarding (`rescuerOnboarding/`, `mail/rescuerEmails.js`)

Design: `docs/rescuer-onboarding.md`. A public form saves an application (table `rescuer_applications`, app-only); an Admin approves or rejects it on the Rescuers page.

- `POST /api/public/rescuer-applications` - no sign-in; bot trap field, 5 per address per hour, same answer for every valid form.
- `GET /api/rescuer-applications[?status=]`, `GET /api/rescuer-applications/:id` - Admin.
- `POST /api/rescuer-applications/:id/approve` - makes the Rescuers record (Active, consents Yes), a Rescuer login linked to it with an unusable password, and a 7-day set-password link, then emails it. Repeating after a failure reuses what was made (`rescuer_id` / `user_id` on the application); a `processing_at` claim stops two clicks both approving.
- `POST /api/rescuer-applications/:id/reject` - `{ reason }`, included in the email.
- `POST /api/admin/rescuers` - "Add Rescuer", same creation without an application (no consents recorded).
- `POST /api/admin/rescuers/:userId/resend-link` - a fresh 7-day link.

The set-password link reuses the password reset storage (`passwordReset/tokens.js`, longer expiry) and `POST /api/password-reset/confirm`. Emails go through Mailgun (`mail/`) and need `APP_BASE_URL` (the app's public address including any sub-path, no trailing slash); without it the email step fails with that message and the rest still works. A Rescuer cannot be created through the Users page's Add User (`CREATABLE_ROLES`).

## Rescuer portal (`rescuerPortal/`)

What a signed-in Rescuer may do. Rescuers are refused on every other route (`requireAuth` denies portal-only roles, `server/auth.js`); these use `requireAnyAuth` and check the role themselves. Who the rescuer is comes from their login (Users > Linked Rescuer, which must point at an Active Rescuers record), never from the request.

- `GET /api/rescuer-portal/options` - breed and colour lists.
- `GET /api/rescuer-portal/cats` - their own cats (name, status, date, file counts; read-only).
- `POST /api/rescuer-portal/cats` - add a cat: only the allowed fields are read, status Intake, linked to them (`createCatFromInput` in `cats.js`, shared with staff Add Cat). A breed/colour off the lists goes in Special Notes. 20 cats per rescuer per 24 hours.
- `POST /api/rescuer-portal/cats/:id/files` - `kind` = photos | videos | medicalDocuments plus `file`; their own cat, only while it is Intake, within the caps in `src/constants/rescuerPortal.js` (shared with the Add Cat page).

## Setup

```
cd server
npm install
cp .env.example .env   # then fill in your Monday API token
npm start
```

Runs on `http://localhost:4000` by default. The frontend's `.env` needs
`VITE_SERVER_URL` pointing at wherever this is running (already set to
`http://localhost:4000` for local dev).

`ALLOWED_ORIGIN` in `.env` is a comma-separated list of origins allowed to
call this server - it must include whatever the frontend is actually served
from (the local Vite dev server, and the deployed GitHub Pages origin).

## Deployment

This needs to run somewhere persistent (GitHub Pages only serves static
files, and GitHub Actions runners aren't meant to host a long-running
service). Deploy this folder as its own service - e.g. on Render:

- Root directory: `server`
- Build command: `npm install`
- Start command: `npm start`
- Environment variables: `MONDAY_API_TOKEN`, `MONDAY_API_URL`,
  `ALLOWED_ORIGIN` (Render sets `PORT` itself, already handled); for the
  database and its nightly sync also `DATABASE_URL` and `SYNC_ENABLED=true`

Once deployed, set the frontend's `VITE_SERVER_URL` (a GitHub Actions
repository *variable*, not a secret - it's just a public URL) to this
service's URL so the production build points at it.

People links (`people.js`): `GET /api/people/board-links` (Admins) answers which login belongs to each Rescuers and Fosters record, so that a rescuer or foster named on a cat opens their card on the Rescuers or Fosters page (`?user=<login id>`). The front end uses the component `PersonLink` (`src/components/Common/PersonLink`), which shows plain text for anyone who may not open that page.
