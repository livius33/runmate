// Server side of the entitlements (Phase 4): the current user's subscription row → what they may do. Without
// BILLING_ENABLED nothing is read and everything is allowed. Cached per request in the scope.
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { subscription } from '@/lib/db/schema'
import { mine, own } from '@/lib/db/owned'
import { currentScope } from '@/lib/scope'
import { billingEnabled, compEmailsRaw } from './config'
import { verifiedEmail } from './comp-email'
import { SELF_HOST, TRIAL_DAYS, entitlements, isCompEmail, upsellText, type Entitlements, type Feature } from './entitlements'

export type SubscriptionRow = typeof subscription.$inferSelect

const CACHE_KEY = 'billing.entitlements'
export const nowS = () => Math.floor(Date.now() / 1000)

export async function loadSubscription(): Promise<SubscriptionRow | null> {
  const [row] = await db.select().from(subscription).where(own(subscription)).limit(1)
  return row ?? null
}

// A visit (Phase 5 retention, lib/billing/retention.ts): stamped at most once a day; it also voids a deletion reminder.
const SEEN_EVERY_S = 86_400
async function touchLastSeen(row: SubscriptionRow): Promise<SubscriptionRow> {
  const t = nowS()
  if (row.lastSeenAt != null && t - row.lastSeenAt < SEEN_EVERY_S) return row
  await db.update(subscription).set({ lastSeenAt: t, noticeSentAt: null }).where(own(subscription))
  return { ...row, lastSeenAt: t, noticeSentAt: null }
}

// First sign-in with billing on: the 30-day trial starts (no card). Returns the row (existing or new); a later visit
// is stamped as activity.
export async function ensureSubscription(): Promise<SubscriptionRow | null> {
  if (!billingEnabled()) return null
  const existing = await loadSubscription()
  if (!existing && (await isCompAccount())) return null      // a complimentary account never starts the trial clock
  if (existing) return touchLastSeen(existing)
  const t = nowS()
  const [row] = await db.insert(subscription)
    .values(mine({ status: 'trialing', trialEndsAt: t + TRIAL_DAYS * 86_400, lastSeenAt: t, updatedAt: t }))
    .onConflictDoNothing()
    .returning()
  return row ?? (await loadSubscription())
}

// The verified email of the signed-in user (Clerk) fed to the pure rule in entitlements.ts. Only looked up when
// COMP_EMAILS is set, once per request (memoised in the scope); any failure reads as "not comp".
async function compInput() {
  const list = compEmailsRaw()
  if (!list.trim()) return { list, email: null }
  const { userId, cache } = currentScope()
  if (!userId) return { list, email: null }
  const key = 'billing.verifiedEmail'
  let p = cache.get(key) as Promise<string | null> | undefined
  if (!p) { p = verifiedEmail(userId); cache.set(key, p) }
  return { list, email: await p }
}

export async function isCompAccount(): Promise<boolean> {
  return billingEnabled() && !currentScope().demo && isCompEmail(await compInput())
}

export async function currentEntitlements(): Promise<Entitlements> {
  if (!billingEnabled() || currentScope().demo) return SELF_HOST      // the demo shows every feature, never prices
  const cache = currentScope().cache
  const hit = cache.get(CACHE_KEY) as Entitlements | undefined
  if (hit) return hit
  const e = entitlements(await loadSubscription(), nowS(), true, await compInput())
  cache.set(CACHE_KEY, e)
  return e
}

// Forget the cached value (after the webhook or a cancellation changed the row in this request).
export function clearEntitlementsCache() {
  currentScope().cache.delete(CACHE_KEY)
}

export const PLUS_REQUIRED = 'plus-required'

// The 402 a gated route answers with: German message, the feature and the state (for the upsell in the UI).
export function featureResponse(feature: Feature, e: Entitlements) {
  return NextResponse.json({ error: upsellText(feature), code: PLUS_REQUIRED, feature, state: e.state }, { status: 402 })
}

// null when allowed, otherwise the 402 response.
export async function requireFeature(feature: Feature): Promise<Response | null> {
  const e = await currentEntitlements()
  return e.features[feature] ? null : featureResponse(feature, e)
}

export async function hasFeature(feature: Feature): Promise<boolean> {
  return (await currentEntitlements()).features[feature]
}
