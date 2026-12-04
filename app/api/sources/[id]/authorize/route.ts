import { NextResponse } from 'next/server'
import { source } from '@/lib/sources/registry'
import { sourceErrorResponse } from '@/lib/sources/http'
import { newOAuthState, OAUTH_STATE_COOKIE, OAUTH_STATE_MAX_AGE_S, oauthRedirectUri, stateCookieValue } from '@/lib/sources/oauth'
import { withUser } from '@/lib/server/scope'
import { intakeBlocked } from '@/lib/legal/intake'
import { jsonBody } from '@/lib/server/body'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

// Start connecting an OAuth source: { consent: true } → { url } of the vendor's consent page. Sets the state cookie the
// callback checks. Nothing is stored before the callback.
export const POST = withUser(async (req: Request, { params }: Ctx) => {
  const blocked = await intakeBlocked()
  if (blocked) return blocked
  const id = (await params).id
  const src = source(id)
  if (!src?.meta.available || src.meta.auth !== 'oauth' || !src.authorizeUrl) return NextResponse.json({ error: 'Unbekannte Quelle' }, { status: 404 })
  const body = await jsonBody(req) as { consent?: unknown } | null
  if (body?.consent !== true) return NextResponse.json({ error: 'Bitte stimme zuerst den Hinweisen zu.' }, { status: 400 })
  const state = newOAuthState()
  let url: string
  try {
    url = src.authorizeUrl(state, oauthRedirectUri(req, src.meta.id))
  } catch (err) {
    return sourceErrorResponse(err, 'sources/authorize')
  }
  const res = NextResponse.json({ ok: true, url })
  res.cookies.set(OAUTH_STATE_COOKIE, stateCookieValue(src.meta.id, state), {
    httpOnly: true, secure: new URL(req.url).protocol === 'https:', sameSite: 'lax', path: `/api/sources/${src.meta.id}/callback`, maxAge: OAUTH_STATE_MAX_AGE_S,
  })
  return res
})
