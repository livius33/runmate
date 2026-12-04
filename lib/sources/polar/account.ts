// Each user's Polar AccessLink connection (the `polar` source): the encrypted user token, Polar's user id, consent and
// the last error state as a code. Routes only learn whether a connection exists and what state it is in.
import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { polarAccounts } from '@/lib/db/schema'
import { mine, own } from '@/lib/db/owned'
import { decrypt, encrypt } from '@/lib/crypto'
import type { SourceErrorCode } from '@/lib/sources/types'

const now = () => Math.floor(Date.now() / 1000)

export async function savePolarAccount(a: { token: string; polarUserId: string; expiresIn: number | null }) {
  const t = now()
  const set = {
    polarUserId: a.polarUserId,
    tokenEnc: encrypt(a.token),
    tokenExpiresAt: a.expiresIn ? t + Math.round(a.expiresIn) : null,
    consentedAt: t,
    errorCode: null,
    errorAt: null,
    updatedAt: t,
  }
  await db.insert(polarAccounts).values(mine(set)).onConflictDoUpdate({ target: polarAccounts.userId, set })
}

export async function deletePolarAccount() {
  await db.delete(polarAccounts).where(own(polarAccounts))
}

// Status only: never the token.
export async function polarAccountStatus() {
  const [row] = await db
    .select({ syncedAt: polarAccounts.syncedAt, consentedAt: polarAccounts.consentedAt, errorCode: polarAccounts.errorCode, errorAt: polarAccounts.errorAt, tokenExpiresAt: polarAccounts.tokenExpiresAt })
    .from(polarAccounts).where(own(polarAccounts)).limit(1)
  return {
    connected: !!row,
    syncedAt: row?.syncedAt ?? null,
    consentedAt: row?.consentedAt ?? null,
    errorCode: (row?.errorCode ?? null) as SourceErrorCode | null,
    errorAt: row?.errorAt ?? null,
    tokenExpiresAt: row?.tokenExpiresAt ?? null,
  }
}

export async function loadPolarAccount(): Promise<{ token: string; polarUserId: string } | null> {
  const [row] = await db.select({ tokenEnc: polarAccounts.tokenEnc, polarUserId: polarAccounts.polarUserId }).from(polarAccounts).where(own(polarAccounts)).limit(1)
  return row ? { token: decrypt(row.tokenEnc), polarUserId: row.polarUserId } : null
}

export async function markPolarSynced(errorCode: SourceErrorCode | null = null) {
  const t = now()
  await db.update(polarAccounts).set({ syncedAt: t, errorCode, errorAt: errorCode ? t : null }).where(own(polarAccounts))
}

export async function polarUserIds(): Promise<string[]> {
  // cross-user: the cron job lists whom to sync, then runs each user in their own scope
  const rows = await db.select({ userId: polarAccounts.userId }).from(polarAccounts).orderBy(sql`${polarAccounts.syncedAt} asc nulls first`)
  return rows.map((r) => r.userId)
}
