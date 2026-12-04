// The verified email address of a user at Clerk, for COMP_EMAILS (lib/billing/entitlements.ts). Only the user's primary
// address counts, and only when Clerk has verified it. Cached per user for a few minutes (no Clerk call per request);
// any failure answers null, so an account never becomes complimentary by accident.
import { clerkClient } from '@clerk/nextjs/server'

export const COMP_EMAIL_CACHE_MS = 5 * 60_000
const CACHE_MAX = 1000
const cache = new Map<string, { email: string | null; until: number }>()

export async function verifiedEmail(userId: string, now = Date.now()): Promise<string | null> {
  const hit = cache.get(userId)
  if (hit && hit.until > now) return hit.email
  let email: string | null = null
  try {
    const a = (await (await clerkClient()).users.getUser(userId)).primaryEmailAddress
    email = a && a.verification?.status === 'verified' ? a.emailAddress.trim().toLowerCase() : null
  } catch {
    return null
  }
  if (cache.size >= CACHE_MAX) cache.clear()
  cache.set(userId, { email, until: now + COMP_EMAIL_CACHE_MS })
  return email
}
