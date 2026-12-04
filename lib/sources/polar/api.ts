// Polar AccessLink v3 over HTTP (https://www.polar.com/accesslink-api/): the OAuth endpoints, user registration and
// the non-transactional data endpoints. Every failure becomes a SourceError with a German message; response bodies and
// tokens never reach logs or users. The fetch implementation can be replaced in tests (setPolarFetchForTests).
import { SourceError } from '@/lib/sources/types'

export const POLAR_AUTHORIZE_URL = 'https://flow.polar.com/oauth2/authorization'
export const POLAR_TOKEN_URL = 'https://polarremote.com/v2/oauth2/token'
export const POLAR_API = 'https://www.polaraccesslink.com/v3'

// The operator's AccessLink client (admin.polaraccesslink.com). Without both values the source is not offered.
export function polarClient(): { id: string; secret: string } | null {
  const id = process.env.POLAR_CLIENT_ID?.trim()
  const secret = process.env.POLAR_CLIENT_SECRET?.trim()
  return id && secret ? { id, secret } : null
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>
let fetchImpl: Fetch | null = null
export function setPolarFetchForTests(f: Fetch | null) { fetchImpl = f }
const doFetch: Fetch = (url, init) => (fetchImpl ?? fetch)(url, { ...init, signal: init?.signal ?? AbortSignal.timeout(20_000) })

export const POLAR_MESSAGES = {
  'not-connected': 'Polar ist nicht verbunden (Einstellungen → Datenquellen).',
  auth: 'Polar hat den Zugriff für runmate beendet. Bitte verbinde Polar in den Einstellungen neu.',
  consents: 'Polar gibt deine Daten erst frei, wenn du in deinem Polar-Konto (account.polar.com) alle Pflicht-Einwilligungen bestätigt hast.',
  'rate-limited': 'Polar begrenzt gerade die Anfragen. Bitte später erneut synchronisieren.',
  unavailable: 'Polar ist gerade nicht erreichbar. Bitte später erneut versuchen.',
  'not-configured': 'Die Polar-Anbindung ist auf diesem Server nicht eingerichtet.',
  denied: 'Die Verbindung mit Polar wurde abgebrochen oder abgelehnt.',
  invalid: 'Die Antwort von Polar war unvollständig. Bitte erneut verbinden.',
  unknown: 'Polar-Abruf fehlgeschlagen. Bitte später erneut versuchen.',
} as const

const err = (code: ConstructorParameters<typeof SourceError>[0], key: keyof typeof POLAR_MESSAGES = code as never) =>
  new SourceError(code, POLAR_MESSAGES[key])
export const polarError = err

// HTTP status → SourceError. 403 on user resources = mandatory consents missing in the Polar account (per the docs).
export function statusError(status: number): SourceError {
  if (status === 401) return err('auth')
  if (status === 403) return err('auth', 'consents')
  if (status === 429) return err('rate-limited')
  if (status >= 500) return err('unavailable')
  return err('unknown')
}

async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await doFetch(url, init)
  } catch {
    throw err('unavailable')                 // network error or timeout; the error itself can carry the URL
  }
}

const basic = (c: { id: string; secret: string }) => `Basic ${Buffer.from(`${c.id}:${c.secret}`).toString('base64')}`

export function authorizeUrl(clientId: string, state: string, redirectUri: string): string {
  const q = new URLSearchParams({ response_type: 'code', client_id: clientId, scope: 'accesslink.read_all', state, redirect_uri: redirectUri })
  return `${POLAR_AUTHORIZE_URL}?${q}`
}

// Authorization code → user token. The code is single-use; Polar deletes all tokens when it is reused.
export async function exchangeCode(c: { id: string; secret: string }, code: string, redirectUri: string) {
  const r = await send(POLAR_TOKEN_URL, {
    method: 'POST',
    headers: { Authorization: basic(c), 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json;charset=UTF-8' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri }),
  })
  if (r.status === 400 || r.status === 401) throw err('auth', 'denied')
  if (!r.ok) throw statusError(r.status)
  const d = await r.json().catch(() => null) as { access_token?: unknown; expires_in?: unknown; x_user_id?: unknown } | null
  const token = typeof d?.access_token === 'string' ? d.access_token : null
  const userId = typeof d?.x_user_id === 'number' || typeof d?.x_user_id === 'string' ? String(d.x_user_id) : null
  if (!token || !userId || !/^\d+$/.test(userId)) throw err('invalid')
  const expiresIn = typeof d?.expires_in === 'number' && d.expires_in > 0 ? d.expires_in : null
  return { token, polarUserId: userId, expiresIn }
}

// Registers the user with our client (needed before any data call). 409 = already registered: fine.
export async function registerUser(token: string, memberId: string) {
  const r = await send(`${POLAR_API}/users`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ 'member-id': memberId }),
  })
  if (r.ok || r.status === 409) return
  throw statusError(r.status)
}

// De-registers the user, which revokes the token at Polar. 204 = done, 404 = already gone.
export async function deregisterUser(token: string, polarUserId: string) {
  const r = await send(`${POLAR_API}/users/${encodeURIComponent(polarUserId)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
  if (r.ok || r.status === 404 || r.status === 401) return
  throw statusError(r.status)
}

// GET a user resource as JSON. null = no data (204 or 404: e.g. no sleep recorded that night).
export async function getJson<T>(token: string, path: string): Promise<T | null> {
  const r = await send(`${POLAR_API}${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } })
  if (r.status === 204 || r.status === 404) return null
  if (!r.ok) throw statusError(r.status)
  return await r.json().catch(() => { throw err('invalid') }) as T
}

export async function getBytes(token: string, path: string): Promise<Uint8Array | null> {
  const r = await send(`${POLAR_API}${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: '*/*' } })
  if (r.status === 204 || r.status === 404) return null
  if (!r.ok) throw statusError(r.status)
  return new Uint8Array(await r.arrayBuffer())
}
