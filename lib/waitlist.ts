// The waitlist was removed on 2026-12-19: its confirmation mail was never sent. Nothing writes to the table any more.
// The form promised to delete unconfirmed addresses after 7 days, so the daily cron does that; the table can go once it
// is empty. Not a user table: no owner filter (lib/db/public-schema.ts).
import { and, isNull, lt } from 'drizzle-orm'
import { db } from '@/lib/db'
import { waitlist } from '@/lib/db/public-schema'

export const WAITLIST_KEEP_S = 7 * 86_400

export async function purgeWaitlist(now = Math.floor(Date.now() / 1000)): Promise<void> {
  await db.delete(waitlist).where(and(isNull(waitlist.confirmedAt), lt(waitlist.createdAt, now - WAITLIST_KEEP_S)))
}
