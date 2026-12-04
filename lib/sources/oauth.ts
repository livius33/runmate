// The OAuth round trip of a source (auth: 'oauth'), shared by app/api/sources/[id]/authorize and …/callback: the
// redirect URI (fixed per source; it must match the one registered with the vendor) and the state cookie that ties
// the callback to the browser that started it (CSRF). Pure apart from reading APP_HOST.
import { randomBytes, timingSafeEqual } from 'node:crypto'

export const OAUTH_STATE_COOKIE = 'runmate_oauth_state'
export const OAUTH_STATE_MAX_AGE_S = 600

// https://<APP_HOST>/api/sources/<id>/callback; without APP_HOST (local dev) the request's own origin.
export function oauthRedirectUri(req: Request, id: string, appHost = process.env.APP_HOST): string {
  const base = appHost?.trim() ? `https://${appHost.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '')}` : new URL(req.url).origin
  return `${base}/api/sources/${encodeURIComponent(id)}/callback`
}

export const newOAuthState = () => randomBytes(24).toString('base64url')

// Cookie value: '<source id>.<state>'.
export const stateCookieValue = (id: string, state: string) => `${id}.${state}`

export function stateMatches(cookie: string | undefined, id: string, state: string | null): boolean {
  if (!cookie || !state) return false
  const want = Buffer.from(stateCookieValue(id, state))
  const got = Buffer.from(cookie)
  return want.length === got.length && timingSafeEqual(want, got)
}

// Where the callback sends the browser back to: the source's card in Settings, with the outcome for the card to show.
export function settingsReturnUrl(req: Request, id: string, outcome: { ok: true } | { error: string }): URL {
  const url = new URL('/settings', req.url)
  url.searchParams.set('quelle', id)
  if ('ok' in outcome) url.searchParams.set('verbunden', '1')
  else url.searchParams.set('fehler', outcome.error)
  url.hash = 'datenquellen'
  return url
}
