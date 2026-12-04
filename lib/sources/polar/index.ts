// Source `polar`: Polar AccessLink v3, the official, self-serve Polar API (docs/research/data-sources-2026.md §2).
// OAuth: Settings → POST /api/sources/polar/authorize (consent, state cookie) → Polar Flow → GET
// /api/sources/polar/callback → connect({ code, redirectUri, consent }). The token does not expire unless revoked.
// Pull: exercises of the last 30 days (only those uploaded after connecting; AccessLink's limit), detail from the
// exercise's FIT file through the file importer's parser, nights from sleep + Nightly Recharge. Offered only when the
// operator has set POLAR_CLIENT_ID and POLAR_CLIENT_SECRET.
import { createHash } from 'node:crypto'
import { z } from 'zod'
import { uid } from '@/lib/db/owned'
import { currentScope } from '@/lib/scope'
import { timeZone } from '@/lib/dates'
import { loadDaily } from '@/lib/wellness/store'
import { isImportedSport } from '@/lib/sources/sports'
import { parseFit } from '@/lib/sources/file/fit'
import { SourceError, type ActivitySource, type ActivitySummary, type ListQuery, type SourceStatus } from '@/lib/sources/types'
import {
  authorizeUrl, deregisterUser, exchangeCode, getBytes, getJson, polarClient, polarError, POLAR_MESSAGES, registerUser,
} from './api'
import { deletePolarAccount, loadPolarAccount, markPolarSynced, polarAccountStatus, polarUserIds, savePolarAccount } from './account'
import { emptyNight, toNight, toSummary, type PolarExercise, type PolarRecharge, type PolarSleep } from './map'

const ACCOUNT_KEY = 'polar.account'

// Shown before the redirect to Polar (Polar API agreement §3.1.2/§3.1.6: say what is retrieved and that it is stored).
export const POLAR_CONSENT_TEXT = [
  'runmate ruft über die offizielle Polar-Schnittstelle (AccessLink) deine Trainingseinheiten mit ihren FIT-Dateien sowie Schlaf und Nightly Recharge (HRV, Herzfrequenz in der Nacht) ab und speichert sie dauerhaft in deinem runmate-Konto, bis du sie löschst.',
  'Polar gibt nur Einheiten frei, die nach dem Verbinden in Polar Flow ankommen, jeweils aus den letzten 30 Tagen. Ältere Läufe kannst du als Datei importieren.',
  'Für Herzfrequenz und andere Gesundheitswerte gilt deine gesonderte Einwilligung unter „Gesundheitsdaten“.',
  'Du kannst die Verbindung jederzeit hier trennen; runmate meldet dich dann bei Polar ab und löscht den Zugangsschlüssel.',
]

const Connect = z.object({
  code: z.string().trim().min(1).max(500),
  redirectUri: z.string().url().max(500),
  consent: z.literal(true),
})

// Polar's member id for this user: stable, but not the runmate user id itself.
const memberId = (userId: string) => createHash('sha256').update(`runmate-polar:${userId}`).digest('hex').slice(0, 32)

const ID = /^[A-Za-z0-9_-]{1,64}$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

function client() {
  const c = polarClient()
  if (!c) throw polarError('unavailable', 'not-configured')
  return c
}

// The user's token, once per request (lib/scope.ts cache).
async function account(): Promise<{ token: string; polarUserId: string }> {
  client()
  uid()
  const cache = currentScope().cache
  const hit = cache.get(ACCOUNT_KEY) as Promise<{ token: string; polarUserId: string } | null> | undefined
  const p = hit ?? loadPolarAccount()
  if (!hit) cache.set(ACCOUNT_KEY, p)
  const a = await p
  if (!a) throw polarError('not-connected')
  return a
}

const startMs = (a: ActivitySummary) => Date.parse(a.startUtc ?? `${a.startLocal}Z`)

async function exercises(): Promise<ActivitySummary[]> {
  const { token } = await account()
  const list = await getJson<PolarExercise[]>(token, '/exercises')
  if (list != null && !Array.isArray(list)) throw polarError('invalid')
  return (list ?? [])
    .map(toSummary)
    .filter((a): a is ActivitySummary => !!a && isImportedSport(a.sport))
    .sort((a, b) => startMs(b) - startMs(a))
}

// De-register this user at Polar, which revokes the token (Polar API agreement §3.3). Never throws; the row itself is
// deleted by the caller (disconnect, or the account deletion's deleteUserData).
export async function revokePolar(): Promise<void> {
  if (!polarClient()) return
  const a = await loadPolarAccount().catch(() => null)
  if (!a) return
  try { await deregisterUser(a.token, a.polarUserId) } catch (err) {
    console.error('[polar] de-register failed:', err instanceof SourceError ? err.code : 'unknown')
  }
}

export const polarSource: ActivitySource = {
  meta: {
    id: 'polar',
    label: 'Polar Flow',
    description: 'Läufe, Krafttraining und Detaildaten sowie Schlaf, HRV und Nachtpuls aus Polar Flow, über Polars offizielle Schnittstelle, ohne Passwort.',
    auth: 'oauth',
    get available() { return polarClient() != null },
    capabilities: { activities: true, detailStreams: true, dailyWellness: true, mode: 'pull', history: false, runs: true },
  },

  consent: POLAR_CONSENT_TEXT,

  async status(): Promise<SourceStatus> {
    if (!polarClient()) return { connected: false, lastSyncAt: null, error: null }
    const s = await polarAccountStatus()
    const at = (t: number | null) => (t ? new Date(t * 1000).toISOString() : null)
    const message = (code: NonNullable<typeof s.errorCode>) => (code in POLAR_MESSAGES ? POLAR_MESSAGES[code as keyof typeof POLAR_MESSAGES] : POLAR_MESSAGES.unknown)
    return {
      connected: s.connected,
      lastSyncAt: at(s.syncedAt),
      error: s.errorCode ? { code: s.errorCode, message: message(s.errorCode), at: at(s.errorAt) } : null,
      details: { consentedAt: s.consentedAt, tokenExpiresAt: s.tokenExpiresAt },
    }
  },

  authorizeUrl(state: string, redirectUri: string) {
    return authorizeUrl(client().id, state, redirectUri)
  },

  // The OAuth callback: code → token, register the user with our client, then store. A failed registration stores
  // nothing (the code is spent; the user starts again from Settings).
  async connect(input: unknown) {
    const c = client()
    const parsed = Connect.safeParse(input)
    if (!parsed.success) throw polarError('invalid')
    const { token, polarUserId, expiresIn } = await exchangeCode(c, parsed.data.code, parsed.data.redirectUri)
    await registerUser(token, memberId(uid()))
    await savePolarAccount({ token, polarUserId, expiresIn })
    currentScope().cache.set(ACCOUNT_KEY, Promise.resolve({ token, polarUserId }))
    return polarSource.status()
  },

  // De-registers at Polar (revokes the token) when possible, then deletes the stored token either way.
  async disconnect() {
    client()
    await revokePolar()
    currentScope().cache.delete(ACCOUNT_KEY)
    await deletePolarAccount()
  },

  async listActivities(q: ListQuery) {
    const all = await exercises()
    if ('page' in q) {
      const from = q.page * q.pageSize
      return { items: all.slice(from, from + q.pageSize), hasMore: all.length > from + q.pageSize }
    }
    const since = q.since.getTime()
    return { items: all.filter((a) => startMs(a) >= since), hasMore: false }
  },

  async getActivityDetail(id: string) {
    if (!ID.test(id)) throw polarError('invalid')
    const { token } = await account()
    const bytes = await getBytes(token, `/exercises/${id}/fit`)
    if (!bytes?.length) throw new SourceError('invalid', 'Polar liefert für diese Einheit keine FIT-Datei (nur die letzten 30 Tage).')
    let parsed
    try { parsed = await parseFit(bytes, id, timeZone()) } catch { throw new SourceError('invalid', 'Die FIT-Datei von Polar ließ sich nicht lesen.') }
    const first = parsed[0]
    if (!first) throw new SourceError('invalid', 'Die FIT-Datei von Polar enthält keine Einheit.')
    return first.detail
  },

  // Stored nights (the sync's wellness step fetches them with fetchNight).
  async getDaily(date: string) {
    client()
    return loadDaily(date)
  },

  // One night: sleep first; Nightly Recharge (HRV, night heart rate) only when there was sleep and a request is left.
  async fetchNight(date: string, requestsLeft: number) {
    if (!DATE.test(date)) throw polarError('invalid')
    const { token } = await account()
    const sleep = await getJson<PolarSleep>(token, `/users/sleep/${date}`)
    const night = toNight(date, sleep, null)
    if (night.sleepS == null) return { night: emptyNight(date), requests: 1 }
    if (requestsLeft < 2) return { night, requests: 1 }
    try {
      const recharge = await getJson<PolarRecharge>(token, `/users/nightly-recharge/${date}`)
      return { night: toNight(date, sleep, recharge), requests: 2 }
    } catch (err) {
      if (err instanceof SourceError && (err.code === 'rate-limited' || err.code === 'auth')) throw err
      return { night, requests: 2 }
    }
  },

  connectedUsers: async () => (polarClient() ? polarUserIds() : []),

  async markSynced(error) {
    await markPolarSynced(error?.code ?? null)
  },
}
