// Each user's intervals.icu connection, one JSON value in the settings store (no table of its own): the encrypted token,
// consent and the last error state. The token never leaves this module except to the source itself, and the account
// export leaves the whole value out (lib/account/data.ts SECRET_SETTINGS).
import { decrypt, encrypt } from '@/lib/crypto'
import { compareAndSetSetting, deleteSettings, getSetting, getSettingJson, setSettingJson, usersWithSetting } from '@/lib/db/settings'
import type { SourceErrorCode } from '@/lib/sources/types'

export const INTERVALS_ACCOUNT_KEY = 'intervals_account'
const PUSHED_KEY = 'intervals_pushed'

interface Stored { tokenEnc: string; consentedAt: number; syncedAt: number | null; errorCode: SourceErrorCode | null; errorAt: number | null }

const now = () => Math.floor(Date.now() / 1000)

export const saveIntervalsAccount = (token: string) =>
  setSettingJson(INTERVALS_ACCOUNT_KEY, { tokenEnc: encrypt(token), consentedAt: now(), syncedAt: null, errorCode: null, errorAt: null } satisfies Stored)

export const deleteIntervalsAccount = () => deleteSettings([INTERVALS_ACCOUNT_KEY, PUSHED_KEY])

// Status only: never the token.
export async function intervalsAccountStatus() {
  const a = await getSettingJson<Stored>(INTERVALS_ACCOUNT_KEY)
  return { connected: !!a?.tokenEnc, syncedAt: a?.syncedAt ?? null, consentedAt: a?.consentedAt ?? null, errorCode: a?.errorCode ?? null, errorAt: a?.errorAt ?? null }
}

export async function loadIntervalsToken(): Promise<string | null> {
  const a = await getSettingJson<Stored>(INTERVALS_ACCOUNT_KEY)
  return a?.tokenEnc ? decrypt(a.tokenEnc) : null
}

// Only while the stored value is the one just read: a sync that ends after "Trennen" must not bring the account back.
export async function markIntervalsSynced(errorCode: SourceErrorCode | null) {
  const raw = await getSetting(INTERVALS_ACCOUNT_KEY)
  if (!raw) return
  const t = now()
  await compareAndSetSetting(INTERVALS_ACCOUNT_KEY, raw, JSON.stringify({ ...JSON.parse(raw) as Stored, syncedAt: t, errorCode, errorAt: errorCode ? t : null }))
}

// Least recently synced first (the cron's order).
export async function intervalsUserIds(): Promise<string[]> {
  const rows = await usersWithSetting(INTERVALS_ACCOUNT_KEY)
  const at = (v: string) => { try { return (JSON.parse(v) as Stored).syncedAt ?? 0 } catch { return 0 } }
  return rows.sort((a, b) => at(a.value) - at(b.value)).map((r) => r.userId)
}

// What runmate put into the calendar there: day → content hash.
export const loadPushed = async () => (await getSettingJson<Record<string, string>>(PUSHED_KEY)) ?? {}
export const savePushed = (p: Record<string, string>) => setSettingJson(PUSHED_KEY, p)
