// Syncing pull sources (today: the Garmin login): the last days, one page of history, and detail data for runs that
// still lack it. Works on any ActivitySource; the plan engine runs once after a sync.
import { and, desc, eq, inArray, isNotNull, or, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { activities } from '@/lib/db/schema'
import { own } from '@/lib/db/owned'
import { getSettingJson, setSettingJson } from '@/lib/db/settings'
import { RUN_ACTIVITY_TYPES } from '@/lib/analytics/run-view'
import { refreshHrMaxSafe } from '@/lib/analytics/hrmax-store'
import { runAndSaveEngine } from '@/lib/plan/engine-store'
import { ensureLiveBlocks } from '@/lib/plan/live-blocks'
import { loadPlan } from '@/lib/plan/load'
import type { PlanSession } from '@/lib/plan/types'
import { todayLocal } from '@/lib/dates'
import { isMissingTable, loadStoredNights, saveNights } from '@/lib/wellness/store'
import { wellnessStep } from '@/lib/wellness/sync'
import { GARMIN_MAX_HR_KEY, saveGarminZones } from '@/lib/profile-store'
import { storeDetail, upsertSummary } from './ingest'
import { connectedPullSources } from './registry'
import { SourceError, type ActivitySource, type LastSync, type SourceErrorCode, type SourceId, type SyncResult } from './types'

export type { LastSync, SyncResult } from './types'

const lastSyncKey = (id: SourceId) => `last_sync:${id}`


const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const empty = (): SyncResult => ({ inserted: 0, updated: 0, duplicates: 0, enriched: 0, failed: 0, remaining: 0, log: [] })

// Runs of this source still missing splits or streams (cross-training rows carry no detail data).
const missingDetail = (id: SourceId) => and(
  eq(activities.source, id),
  isNotNull(activities.sourceActivityId),
  inArray(activities.type, RUN_ACTIVITY_TYPES),
  or(eq(activities.hasDetailedData, false), eq(activities.hasStreams, false)),
)

// A safe message for the user: SourceErrors as they are, anything else neutral (library errors can carry request data).
export const safeError = (err: unknown) =>
  err instanceof SourceError ? err : new SourceError('unknown', 'Synchronisierung fehlgeschlagen. Bitte später erneut versuchen.')

export async function loadLastSync(id: SourceId): Promise<LastSync | null> {
  return getSettingJson<LastSync>(lastSyncKey(id))
}

// Detail data for one stored activity, from its source.
export async function enrichActivity(src: ActivitySource, activityId: string, sourceActivityId: string, plan?: PlanSession[]) {
  if (!src.getActivityDetail) throw new SourceError('invalid', 'Diese Quelle liefert keine Detaildaten nach.')
  return storeDetail(activityId, await src.getActivityDetail(sourceActivityId), plan)
}

async function enrichPending(src: ActivitySource, limit: number, r: SyncResult) {
  const pending = await db
    .select({ id: activities.id, sourceActivityId: activities.sourceActivityId })
    .from(activities)
    .where(own(activities, missingDetail(src.meta.id)))
    .orderBy(desc(activities.date))
    .limit(limit)
  for (const row of pending) {
    try {
      await enrichActivity(src, row.id, row.sourceActivityId!)
      r.enriched++
      await sleep(200)
    } catch (err) {
      r.failed++
      const e = safeError(err)
      r.log.push(`enrich failed: ${row.sourceActivityId} (${e.code})`)
      if (e.code === 'rate-limited' || e.code === 'not-connected') break
    }
  }
  const [counts] = await db.select({ n: sql<number>`count(*)::int` }).from(activities).where(own(activities, missingDetail(src.meta.id)))
  r.remaining = counts?.n ?? 0
}

// The last `days` from one source, then detail data for up to `enrichLimit` runs, newest first (8 per call keeps one
// request within 60 s). Saves the result (and a failure) as the source's last sync. An activity that cannot be stored
// counts as failed and the others go on; such a sync is saved with `error`, so it covers no days (the engine's
// loadSyncedThrough): a run that is missing here must not turn its session into a missed one. The next sync fetches
// it again.
export async function syncSource(src: ActivitySource, { days = 28, enrichLimit = 8 } = {}): Promise<SyncResult> {
  const r = empty()
  try {
    if (!src.listActivities) throw new SourceError('invalid', 'Diese Quelle kann nicht synchronisiert werden.')
    const { items } = await src.listActivities({ since: new Date(Date.now() - days * 86_400_000) })
    let lost = 0
    for (const a of items) {
      let u: Awaited<ReturnType<typeof upsertSummary>>
      try {
        u = await upsertSummary(src.meta.id, a)
      } catch (err) {
        // Only the error's name goes to the log: a database error's message can carry the row.
        lost++
        r.failed++
        r.log.push(`store failed: ${a.sourceActivityId} (${safeError(err).code})`)
        console.error('[sync] store failed:', src.meta.id, err instanceof Error ? err.name : 'unknown')
        if (lost === items.length) throw err                   // nothing could be stored: the sync failed
        continue
      }
      // Impossible values (ingest.ts PLAUSIBLE): not stored, counted and logged like a failed enrichment.
      if (u.result === 'rejected') { r.failed++; r.log.push(`implausible, skipped: ${a.sourceActivityId} (${u.reason.check})`); continue }
      r[u.result === 'inserted' ? 'inserted' : u.result === 'duplicate' ? 'duplicates' : 'updated']++
    }
    r.log.push(`${src.meta.id}: ${r.inserted} new, ${r.updated} updated, ${r.duplicates} duplicates`)
    if (src.meta.capabilities.detailStreams) await enrichPending(src, enrichLimit, r)
    r.log.push(`${src.meta.id}: enriched ${r.enriched}, remaining ${r.remaining}`)
    // Last nights' sleep, HRV and resting HR: before the engine reads them (runSync). Never fails the sync.
    const fetchNight = src.fetchNight?.bind(src)
    if (src.meta.capabilities.dailyWellness && fetchNight) {
      await wellnessStep(r.log, async () => ({
        today: todayLocal(), nowS: Math.floor(Date.now() / 1000), dayOf: (d: Date) => todayLocal(d), fetchNight,
        load: loadStoredNights, save: (nights) => saveNights(src.meta.id, nights),
      }), isMissingTable, `${src.meta.id} wellness`)
    }
    // The runner's zones from the source's profile (kept only while they have no own zones). Never fails the sync.
    if (src.fetchHrZones) {
      try {
        const z = await src.fetchHrZones()
        if (z) {
          const done = await saveGarminZones(z.floors, z.factory)
          r.log.push(`${src.meta.id} zones: ${done === 'save' ? 'stored' : done === 'clear' ? 'factory zones removed' : z.factory ? 'factory zones ignored' : 'own zones kept'}`)
          await setSettingJson(GARMIN_MAX_HR_KEY, z.maxHr)   // shown next to the zones when it differs from the HFmax
        }
      } catch (err) {
        r.log.push(`${src.meta.id} zones failed (${err instanceof SourceError ? err.code : 'unknown'})`)
      }
    }
    const { log: _, ...summary } = r
    const gap = lost ? { error: `${lost} ${lost === 1 ? 'Aktivität konnte' : 'Aktivitäten konnten'} nicht gespeichert werden.`, errorCode: 'unknown' as const } : {}
    await setSettingJson(lastSyncKey(src.meta.id), { at: new Date().toISOString(), source: src.meta.id, ...summary, ...gap } satisfies LastSync)
    await src.markSynced?.(null)
    return r
  } catch (err) {
    const e = safeError(err)
    const { log: _, ...summary } = r
    await Promise.all([
      setSettingJson(lastSyncKey(src.meta.id), { at: new Date().toISOString(), source: src.meta.id, ...summary, error: e.message, errorCode: e.code } satisfies LastSync),
      src.markSynced?.(e),
    ]).catch(() => {})
    throw e
  }
}

// Every connected pull source of this user, then the plan engine (after the sync time is saved: the engine only
// treats days covered by a sync as missed; it never fails the sync). Throws only when every source failed.
export async function runSync(opts: { days?: number; enrichLimit?: number } = {}): Promise<SyncResult & { errors: { source: SourceId; code: SourceErrorCode; message: string }[] }> {
  const sources = await connectedPullSources()
  if (!sources.length) throw new SourceError('not-connected', 'Keine Datenquelle zum Synchronisieren verbunden (Einstellungen → Datenquellen).')
  const total = { ...empty(), errors: [] as { source: SourceId; code: SourceErrorCode; message: string }[] }
  for (const src of sources) {
    try {
      const r = await syncSource(src, opts)
      for (const k of ['inserted', 'updated', 'duplicates', 'enriched', 'failed', 'remaining'] as const) total[k] += r[k]
      total.log.push(...r.log)
    } catch (err) {
      const e = safeError(err)
      total.errors.push({ source: src.meta.id, code: e.code, message: e.message })
    }
  }
  if (total.errors.length === sources.length) {
    const first = total.errors[0]
    throw new SourceError(first.code, first.message)
  }
  await refreshHrMaxSafe()                  // HFmax from the runs (before the engine, which reads the zones)
  try {
    const engine = await runAndSaveEngine()
    total.log.push(`plan engine: ${engine.log.length} changes in log`)
  } catch (err: any) {
    total.log.push(`plan engine failed: ${err?.message ?? err}`)
  }
  // The plan as it stands now, into calendars that can pass it on to the watch. Never fails the sync.
  for (const src of sources) {
    if (!src.pushPlan) continue
    try {
      await ensureLiveBlocks()
      const p = await src.pushPlan(await loadPlan())
      total.log.push(`${src.meta.id} calendar: ${p.written} written, ${p.removed} removed`)
    } catch (err) {
      total.log.push(`${src.meta.id} calendar failed (${safeError(err).code})`)
    }
  }
  return total
}

// One page of a source's full history (the Settings button walks the pages).
export async function syncHistoryPage(src: ActivitySource, page: number, pageSize = 50) {
  if (!src.listActivities || !src.meta.capabilities.history) throw new SourceError('invalid', 'Diese Quelle hat keine Historie zum Nachladen.')
  const { items, hasMore } = await src.listActivities({ page, pageSize })
  let inserted = 0, updated = 0, duplicates = 0, rejected = 0
  for (const a of items) {
    const u = await upsertSummary(src.meta.id, a)
    if (u.result === 'inserted') inserted++
    else if (u.result === 'duplicate') duplicates++
    else if (u.result === 'rejected') rejected++          // impossible values (ingest.ts PLAUSIBLE): not stored
    else updated++
  }
  if (!hasMore) await refreshHrMaxSafe()          // once, after the last page of the history
  return { inserted, updated, duplicates, rejected, hasMore }
}
