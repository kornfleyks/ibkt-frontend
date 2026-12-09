import { query } from "../database/db.js";

// The table partner_digest (scripts/databaseSchema.js): one row for each Rescue Partner and day, so the daily list goes out once a
// day even if the server restarts or two servers run the job. App-only: never sent to Monday.

// Takes the day's list for a partner, for the single caller that finds no row yet or a failed one with attempts left. Resolves to
// true for that caller. A failed send is tried again by the next run, up to `maxAttempts` times a day.
export async function claimDay(rescuerId, day, { maxAttempts = 3 } = {}) {
  const { rowCount } = await query(
    `insert into partner_digest (rescuer_id, day, attempts) values ($1, $2, 1)
     on conflict (rescuer_id, day) do update set attempts = partner_digest.attempts + 1
       where partner_digest.sent_at is null and partner_digest.attempts < $3`,
    [Number(rescuerId), day, maxAttempts],
  );

  return rowCount > 0;
}

export async function recordSent(rescuerId, day) {
  await query("update partner_digest set sent_at = now() where rescuer_id = $1 and day = $2", [Number(rescuerId), day]);
}

// The time of the newest list sent to a partner (an ISO string), or null.
export async function lastSentAt(rescuerId) {
  const { rows } = await query("select max(sent_at) as at from partner_digest where rescuer_id = $1", [Number(rescuerId)]);

  return rows[0]?.at ? new Date(rows[0].at).toISOString() : null;
}

// The Rescue Partners that already have a list for the day (sent or out of attempts): a Set of rescuer ids as strings.
export async function doneOn(day) {
  const { rows } = await query("select rescuer_id from partner_digest where day = $1 and (sent_at is not null or attempts >= 3)", [day]);

  return new Set(rows.map((row) => String(row.rescuer_id)));
}
