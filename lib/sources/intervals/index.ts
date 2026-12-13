// Source `intervals`: intervals.icu, the official bridge for watches runmate cannot reach itself (Garmin, COROS, Suunto,
// Wahoo, Huawei …): the runner connects the watch there, runmate reads it here (docs/research/data-sources-2026.md §9).
// OAuth like Polar (lib/sources/oauth.ts); the token does not expire unless revoked. Pull: activities with their
// original file, nights, the full history. Push: the planned workouts of the next days into the calendar there, which
// can pass them on to the watch. Offered only when the operator has set INTERVALS_CLIENT_ID and INTERVALS_CLIENT_SECRET.
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { addDays, format, parseISO } from 'date-fns'
import { z } from 'zod'
import { uid } from '@/lib/db/owned'
import { currentScope } from '@/lib/scope'
import { timeZone, todayLocal } from '@/lib/dates'
import { loadDaily } from '@/lib/wellness/store'
import { isImportedSport } from '@/lib/sources/sports'
import { parseFit } from '@/lib/sources/file/fit'
import { encodeWorkout, workoutFileName } from '@/lib/workouts/fit'
import { workoutOf } from '@/lib/workouts/steps'
import type { PlanSession } from '@/lib/plan/types'
import { SourceError, type ActivitySource, type ActivitySummary, type ListQuery, type SourceStatus } from '@/lib/sources/types'
import { authorizeUrl, disconnectApp, exchangeCode, getBytes, getJson, intervalsClient, intervalsError, INTERVALS_MESSAGES, write } from './api'
import { deleteIntervalsAccount, intervalsAccountStatus, intervalsUserIds, loadIntervalsToken, loadPushed, markIntervalsSynced, saveIntervalsAccount, savePushed } from './account'
import { ACTIVITY_FIELDS, toNight, toSummary, type IcuActivity, type IcuWellness } from './map'

const CACHE_KEY = 'intervals.token'
const MAX_FILE_BYTES = 50 * 1024 * 1024
export const PUSH_DAYS = 10

export const INTERVALS_CONSENT_TEXT = [
  'runmate ruft über die offizielle Schnittstelle von intervals.icu deine Aktivitäten mit ihren Aufzeichnungen sowie Schlaf, HRV und Ruhepuls ab und speichert sie in deinem Konto. Deine Uhr (zum Beispiel von Garmin) verbindest du direkt bei intervals.icu; runmate bekommt dafür kein Passwort.',
  `runmate trägt die geplanten Läufe der nächsten ${PUSH_DAYS} Tage in deinen Kalender bei intervals.icu ein und hält sie aktuell. Andere Einträge dort ändert runmate nicht.`,
  'Für Herzfrequenz und andere Gesundheitswerte gilt deine gesonderte Einwilligung unter „Gesundheitsdaten“.',
  'Du kannst die Verbindung jederzeit hier trennen; runmate meldet sich dann bei intervals.icu ab und löscht den Zugangsschlüssel.',
]

const Connect = z.object({ code: z.string().trim().min(1).max(500), redirectUri: z.string().url().max(500), consent: z.literal(true) })
const ID = /^i?\d{1,20}$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const ymd = (d: Date) => format(d, 'yyyy-MM-dd')

function client() {
  const c = intervalsClient()
  if (!c) throw intervalsError('unavailable', 'not-configured')
  return c
}

// The user's token, once per request (lib/scope.ts cache).
async function token(): Promise<string> {
  client()
  uid()
  const cache = currentScope().cache
  const hit = cache.get(CACHE_KEY) as Promise<string | null> | undefined
  const p = hit ?? loadIntervalsToken()
  if (!hit) cache.set(CACHE_KEY, p)
  const t = await p
  if (!t) throw intervalsError('not-connected')
  return t
}

const startMs = (a: ActivitySummary) => Date.parse(a.startUtc ?? `${a.startLocal}Z`)
const usable = (list: IcuActivity[]) => list.map(toSummary).filter((a): a is ActivitySummary => !!a && isImportedSport(a.sport))

// Athlete 0 = the owner of the token. Newest first, as the API returns it.
async function activities(q: Record<string, string>): Promise<IcuActivity[]> {
  const list = await getJson<IcuActivity[]>(await token(), `/athlete/0/activities?${new URLSearchParams({ ...q, fields: ACTIVITY_FIELDS.join(',') })}`)
  if (list != null && !Array.isArray(list)) throw intervalsError('invalid')
  return list ?? []
}

const isFit = (b: Uint8Array) => b.length > 12 && b[8] === 0x2e && b[9] === 0x46 && b[10] === 0x49 && b[11] === 0x54
function unzipped(b: Uint8Array): Uint8Array {
  if (b[0] !== 0x1f || b[1] !== 0x8b) return b
  try { return new Uint8Array(gunzipSync(b, { maxOutputLength: MAX_FILE_BYTES })) } catch { throw new SourceError('invalid', 'Die Datei von intervals.icu ließ sich nicht entpacken.') }
}

// Revokes the token at intervals.icu. Never throws; the stored value is deleted by the caller (disconnect, or the account
// deletion's deleteUserData).
export async function revokeIntervals(): Promise<void> {
  if (!intervalsClient()) return
  const t = await loadIntervalsToken().catch(() => null)
  if (!t) return
  try { await disconnectApp(t) } catch (err) {
    console.error('[intervals] disconnect failed:', err instanceof SourceError ? err.code : 'unknown')
  }
}

const externalId = (date: string) => `runmate-${date}`

export const intervalsSource: ActivitySource = {
  meta: {
    id: 'intervals',
    label: 'intervals.icu',
    description: 'Der offizielle Weg für Garmin, COROS, Suunto und andere Uhren, ohne Passwort: Uhr bei intervals.icu verbinden (kostenlos), dann hier freigeben. runmate liest Läufe, Schlaf und HRV und legt dir die geplanten Workouts in den Kalender dort.',
    auth: 'oauth',
    get available() { return intervalsClient() != null },
    capabilities: { activities: true, detailStreams: true, dailyWellness: true, mode: 'pull', history: true, runs: true },
  },

  consent: INTERVALS_CONSENT_TEXT,

  async status(): Promise<SourceStatus> {
    if (!intervalsClient()) return { connected: false, lastSyncAt: null, error: null }
    const s = await intervalsAccountStatus()
    const at = (t: number | null) => (t ? new Date(t * 1000).toISOString() : null)
    return {
      connected: s.connected,
      lastSyncAt: at(s.syncedAt),
      error: s.errorCode ? { code: s.errorCode, message: s.errorCode in INTERVALS_MESSAGES ? INTERVALS_MESSAGES[s.errorCode as keyof typeof INTERVALS_MESSAGES] : INTERVALS_MESSAGES.unknown, at: at(s.errorAt) } : null,
      details: { consentedAt: s.consentedAt },
    }
  },

  authorizeUrl: (state, redirectUri) => authorizeUrl(client().id, state, redirectUri),

  async connect(input: unknown) {
    const c = client()
    const parsed = Connect.safeParse(input)
    if (!parsed.success) throw intervalsError('invalid')
    const t = await exchangeCode(c, parsed.data.code)
    await saveIntervalsAccount(t)
    currentScope().cache.set(CACHE_KEY, Promise.resolve(t))
    return intervalsSource.status()
  },

  async disconnect() {
    client()
    // The planned workouts runmate put there go too (best effort; the token is gone afterwards).
    try {
      const days = Object.keys(await loadPushed()).filter((d) => d >= todayLocal())
      if (days.length) await write(await token(), 'PUT', '/athlete/0/events/bulk-delete', days.map((d) => ({ external_id: externalId(d) })))
    } catch { /* the runner can delete them there */ }
    await revokeIntervals()
    currentScope().cache.delete(CACHE_KEY)
    await deleteIntervalsAccount()
  },

  async listActivities(q: ListQuery) {
    if ('page' in q) {
      // The API has a limit but no offset: ask for everything up to the end of this page, plus one to see if more follow.
      const end = (q.page + 1) * q.pageSize
      const all = await activities({ oldest: '2000-01-01', limit: String(end + 1) })
      return { items: usable(all.slice(end - q.pageSize, end)), hasMore: all.length > end }
    }
    const since = q.since.getTime()
    // `oldest` is the athlete's local time: a day of margin, then the exact cut.
    const all = await activities({ oldest: ymd(addDays(q.since, -1)) })
    return { items: usable(all).filter((a) => startMs(a) >= since).sort((a, b) => startMs(b) - startMs(a)), hasMore: false }
  },

  // The original file when it is a FIT (laps as the watch recorded them), else the FIT intervals.icu builds.
  async getActivityDetail(id: string) {
    if (!ID.test(id)) throw intervalsError('invalid')
    const t = await token()
    for (const path of [`/activity/${id}/file`, `/activity/${id}/fit-file`]) {
      const raw = await getBytes(t, path)
      const bytes = raw?.length ? unzipped(raw) : null
      if (!bytes || !isFit(bytes)) continue
      try {
        const first = (await parseFit(bytes, id, timeZone()))[0]
        if (first) return first.detail
      } catch { /* damaged original: the generated file may still be readable */ }
    }
    throw new SourceError('invalid', 'intervals.icu liefert für diese Einheit keine lesbare Aufzeichnung.')
  },

  // Stored nights (the sync's wellness step fetches them with fetchNight).
  async getDaily(date: string) {
    client()
    return loadDaily(date)
  },

  async fetchNight(date: string) {
    if (!DATE.test(date)) throw intervalsError('invalid')
    return { night: toNight(date, await getJson<IcuWellness>(await token(), `/athlete/0/wellness/${date}`)), requests: 1 }
  },

  // Today and the next days: new or changed workouts are written (upsert by our own id), days that lost their run are
  // removed. Only entries runmate created are touched.
  async pushPlan(sessions: PlanSession[]) {
    const today = todayLocal(), until = ymd(addDays(parseISO(today), PUSH_DAYS - 1))
    const before = await loadPushed()
    const next: Record<string, string> = {}, events: Record<string, unknown>[] = []
    for (const s of sessions) {
      if (s.date < today || s.date > until) continue
      const w = workoutOf(s)
      if (!w) continue
      const hash = createHash('sha1').update(JSON.stringify([w, s.notes ?? ''])).digest('hex').slice(0, 16)
      next[s.date] = hash
      if (before[s.date] === hash) continue
      events.push({
        category: 'WORKOUT', type: 'Run', start_date_local: `${s.date}T00:00:00`, external_id: externalId(s.date), name: w.name,
        // A fixed time of creation: the same workout gives the same file.
        filename: workoutFileName(w), file_contents_base64: Buffer.from(encodeWorkout(w, parseISO(s.date))).toString('base64'),
      })
    }
    const gone = Object.keys(before).filter((d) => d >= today && !next[d])
    if (!events.length && !gone.length) return { written: 0, removed: 0 }
    const t = await token()
    if (events.length) await write(t, 'POST', '/athlete/0/events/bulk?upsert=true&upsertOnUid=false&updatePlanApplied=false', events)
    if (gone.length) await write(t, 'PUT', '/athlete/0/events/bulk-delete', gone.map((d) => ({ external_id: externalId(d) })))
    await savePushed(next)
    return { written: events.length, removed: gone.length }
  },

  connectedUsers: async () => (intervalsClient() ? intervalsUserIds() : []),

  async markSynced(error) {
    await markIntervalsSynced(error?.code ?? null)
  },
}
