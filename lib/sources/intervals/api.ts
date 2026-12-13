// intervals.icu over HTTP (API description: https://intervals.icu/api/v1/docs): the OAuth endpoints, the read endpoints
// and the calendar. Every failure becomes a SourceError with a German message; response bodies and tokens never reach
// logs or users. The fetch implementation can be replaced in tests (setIntervalsFetchForTests).
import { SourceError } from '@/lib/sources/types'

export const INTERVALS_AUTHORIZE_URL = 'https://intervals.icu/oauth/authorize'
export const INTERVALS_TOKEN_URL = 'https://intervals.icu/api/oauth/token'
export const INTERVALS_API = 'https://intervals.icu/api/v1'
export const INTERVALS_SCOPE = 'ACTIVITY:READ,WELLNESS:READ,CALENDAR:WRITE'

// The operator's app (registered at intervals.icu, approved there). Without both values the source is not offered.
export function intervalsClient(): { id: string; secret: string } | null {
  const id = process.env.INTERVALS_CLIENT_ID?.trim()
  const secret = process.env.INTERVALS_CLIENT_SECRET?.trim()
  return id && secret ? { id, secret } : null
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>
let fetchImpl: Fetch | null = null
export function setIntervalsFetchForTests(f: Fetch | null) { fetchImpl = f }
const doFetch: Fetch = (url, init) => (fetchImpl ?? fetch)(url, { ...init, signal: init?.signal ?? AbortSignal.timeout(20_000) })

export const INTERVALS_MESSAGES = {
  'not-connected': 'intervals.icu ist nicht verbunden (Einstellungen → Datenquellen).',
  auth: 'intervals.icu hat den Zugriff für runmate beendet. Bitte verbinde es in den Einstellungen neu.',
  scope: 'runmate fehlt bei intervals.icu eine Freigabe. Bitte verbinde es neu und bestätige alle Freigaben.',
  'rate-limited': 'intervals.icu begrenzt gerade die Anfragen. Bitte später erneut synchronisieren.',
  unavailable: 'intervals.icu ist gerade nicht erreichbar. Bitte später erneut versuchen.',
  'not-configured': 'Die Anbindung an intervals.icu ist auf diesem Server nicht eingerichtet.',
  denied: 'Die Verbindung mit intervals.icu wurde abgebrochen oder abgelehnt.',
  invalid: 'Die Antwort von intervals.icu war unvollständig. Bitte erneut versuchen.',
  unknown: 'Abruf bei intervals.icu fehlgeschlagen. Bitte später erneut versuchen.',
} as const

export const intervalsError = (code: ConstructorParameters<typeof SourceError>[0], key: keyof typeof INTERVALS_MESSAGES = code as never) =>
  new SourceError(code, INTERVALS_MESSAGES[key])

function statusError(status: number): SourceError {
  if (status === 401) return intervalsError('auth')
  if (status === 403) return intervalsError('auth', 'scope')
  if (status === 429) return intervalsError('rate-limited')
  if (status >= 500) return intervalsError('unavailable')
  return intervalsError('unknown')
}

async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await doFetch(url, init)
  } catch {
    throw intervalsError('unavailable')      // network error or timeout; the error itself can carry the URL
  }
}

export function authorizeUrl(clientId: string, state: string, redirectUri: string): string {
  return `${INTERVALS_AUTHORIZE_URL}?${new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, scope: INTERVALS_SCOPE, state })}`
}

// Authorization code → token (no expiry; valid until revoked). The code lives two minutes.
export async function exchangeCode(c: { id: string; secret: string }, code: string): Promise<string> {
  const r = await send(INTERVALS_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({ client_id: c.id, client_secret: c.secret, code }),
  })
  if (r.status >= 400 && r.status < 429) throw intervalsError('auth', 'denied')
  if (!r.ok) throw statusError(r.status)
  const d = await r.json().catch(() => null) as { access_token?: unknown } | null
  if (typeof d?.access_token !== 'string' || !d.access_token) throw intervalsError('invalid')
  return d.access_token
}

const request = async (token: string, method: string, path: string, body?: unknown) => send(`${INTERVALS_API}${path}`, {
  method,
  headers: { Authorization: `Bearer ${token}`, Accept: '*/*', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
})

// null = nothing there (204, 404).
export async function getJson<T>(token: string, path: string): Promise<T | null> {
  const r = await request(token, 'GET', path)
  if (r.status === 204 || r.status === 404) return null
  if (!r.ok) throw statusError(r.status)
  return await r.json().catch(() => { throw intervalsError('invalid') }) as T
}

export async function getBytes(token: string, path: string): Promise<Uint8Array | null> {
  const r = await request(token, 'GET', path)
  if (r.status === 204 || r.status === 404) return null
  if (!r.ok) throw statusError(r.status)
  return new Uint8Array(await r.arrayBuffer())
}

export async function write(token: string, method: 'POST' | 'PUT', path: string, body: unknown): Promise<void> {
  const r = await request(token, method, path, body)
  if (!r.ok) throw statusError(r.status)
}

// Revokes the token. 401/404 = already gone.
export async function disconnectApp(token: string): Promise<void> {
  const r = await request(token, 'DELETE', '/disconnect-app')
  if (r.ok || r.status === 401 || r.status === 404) return
  throw statusError(r.status)
}
