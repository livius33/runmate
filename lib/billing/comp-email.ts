// The verified email address of a user at Clerk, for COMP_EMAILS (lib/billing/entitlements.ts). Only the user's primary
// address counts, and only when Clerk has verified it. No state here: the caller memoises it per request in the scope
// (lib/billing/access.ts). Any failure answers null, so an account never becomes complimentary by accident.
import { clerkClient } from '@clerk/nextjs/server'

export async function verifiedEmail(userId: string): Promise<string | null> {
  try {
    const a = (await (await clerkClient()).users.getUser(userId)).primaryEmailAddress
    return a && a.verification?.status === 'verified' ? a.emailAddress.trim().toLowerCase() : null
  } catch {
    return null
  }
}
