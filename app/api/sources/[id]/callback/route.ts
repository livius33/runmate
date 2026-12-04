import { NextResponse, type NextRequest } from 'next/server'
import { source } from '@/lib/sources/registry'
import { safeError } from '@/lib/sources/sync'
import { OAUTH_STATE_COOKIE, oauthRedirectUri, settingsReturnUrl, stateMatches } from '@/lib/sources/oauth'
import { withUser } from '@/lib/server/scope'
import { intakeBlocked } from '@/lib/legal/intake'

export const runtime = 'nodejs'
export const maxDuration = 30

type Ctx = { params: Promise<{ id: string }> }

// The vendor sends the browser back here with ?code&state (or ?error). The state must match the cookie set by
// …/authorize in this browser; then the source exchanges the code and stores the connection. Always answers with a
// redirect to Settings, carrying a German message on failure (never the vendor's error text or the code).
export const GET = withUser(async (req: NextRequest, { params }: Ctx) => {
  const id = (await params).id
  const src = source(id)
  const back = (outcome: { ok: true } | { error: string }) => {
    const res = NextResponse.redirect(settingsReturnUrl(req, id, outcome), 303)
    res.cookies.set(OAUTH_STATE_COOKIE, '', { path: `/api/sources/${id}/callback`, maxAge: 0 })
    return res
  }
  if (!src?.meta.available || src.meta.auth !== 'oauth' || !src.connect) return back({ error: 'Unbekannte Quelle.' })
  const q = req.nextUrl.searchParams
  if (!stateMatches(req.cookies.get(OAUTH_STATE_COOKIE)?.value, src.meta.id, q.get('state'))) {
    return back({ error: 'Die Anmeldung ist abgelaufen oder kam aus einem anderen Browser. Bitte starte das Verbinden noch einmal.' })
  }
  if (q.get('error') || !q.get('code')) return back({ error: 'Die Verbindung wurde abgebrochen oder abgelehnt.' })
  const blocked = await intakeBlocked()
  if (blocked) {
    const d = await blocked.json().catch(() => null) as { error?: unknown } | null
    return back({ error: typeof d?.error === 'string' ? d.error : 'Neue Daten können gerade nicht übernommen werden.' })
  }
  try {
    await src.connect({ code: q.get('code'), redirectUri: oauthRedirectUri(req, src.meta.id), consent: true })
    return back({ ok: true })
  } catch (err) {
    const e = safeError(err)
    console.error('[sources/callback]', src.meta.id, e.code)
    return back({ error: e.message })
  }
})
