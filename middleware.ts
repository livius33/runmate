import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { authorizedParties, foreignOrigin } from '@/lib/server/origin'
import { userAllowed } from '@/lib/server/allowlist'

// Cron routes carry no Clerk session; they authenticate with CRON_SECRET themselves.
// The calendar feed is read by calendar apps and the Apple Health upload comes from an iOS Shortcut (no login);
// both check their own secret token.
// Webhooks (Paddle, Clerk) verify their own signatures. The legal pages and the cancellation page (§312k BGB) must be
// reachable without an account (Phase 4).
// Marketing (Phase 6): the landing page in de and en, pricing, the methodology pages, the waitlist and its confirm
// links, SEO files and the OG images; the read-only demo and sign-up (Phase 5).
const isPublicRoute = createRouteMatcher([
  '/sign-in(.*)', '/sign-up(.*)', '/api/cron(.*)', '/api/calendar/(.*)', '/api/health/(.*)',
  '/api/billing/webhook', '/api/billing/cancel-request', '/api/webhooks/(.*)',
  '/impressum', '/datenschutz', '/agb', '/kuendigen',
  '/', '/en(.*)', '/preise', '/methoden(.*)', '/warteliste(.*)', '/api/waitlist(.*)',
  '/sitemap.xml', '/robots.txt', '/opengraph-image(.*)', '/demo(.*)',
  // Astryx page templates (18-01, temporary): 404 unless NEXT_PUBLIC_THEME_PREVIEW=1 (app/vorlagen/layout.tsx)
  '/vorlagen(.*)',
])

export default clerkMiddleware(async (auth, req) => {
  // Signed in, the landing page is not where you want to be: straight to the plan (the page itself stays static).
  if (req.nextUrl.pathname === '/') {
    const { userId } = await auth()
    if (userId) return NextResponse.redirect(new URL('/plan', req.url))
    return
  }
  if (isPublicRoute(req)) return
  // A browser posting from another site (APP_HOST set only; lib/server/origin.ts).
  if (foreignOrigin(req)) return NextResponse.json({ error: 'Anfrage von fremder Herkunft abgelehnt' }, { status: 403 })

  // ALLOWED_EMAILS (lib/server/allowlist.ts); handlers check it again where they establish the user.
  const { userId, sessionClaims } = await auth.protect()
  if (!(await userAllowed(userId, sessionClaims?.email))) {
    const signInUrl = new URL('/sign-in', req.url)
    signInUrl.searchParams.set('error', 'unauthorized')
    return NextResponse.redirect(signInUrl)
  }
}, (req) => {
  const parties = authorizedParties(req.nextUrl.origin)
  return parties ? { authorizedParties: parties } : {}
})

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
}
