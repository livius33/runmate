// DB side of the HFmax learned from runs (lib/analytics/hrmax-observed.ts). The observation is NOT recomputed per
// request: the profile is loaded on every request (lib/profile-store.ts), so it only reads one small settings row
// ('hrmax_observed'). The aggregate is refreshed after data comes in (sync, history, import, Apple Health push) with
// one query over the runs of the last 24 months. Per-user key/value only (lib/db/settings.ts), no new table; being
// derived health data it is deleted with the health data (lib/account/data.ts) and exported with the settings.
import { gte, inArray, isNotNull } from 'drizzle-orm'
import { db } from '@/lib/db'
import { activities } from '@/lib/db/schema'
import { own } from '@/lib/db/owned'
import { getSettingJson, mergeSettingJson, setSettingJson } from '@/lib/db/settings'
import { todayLocal } from '@/lib/dates'
import { currentScope, scopeUserId } from '@/lib/scope'
import { resolveProfile } from '@/lib/profile'
import { HRMAX_OBSERVED_KEY, loadHrMaxInputs, loadOwnProfile } from '@/lib/profile-store'
import { RUN_ACTIVITY_TYPES } from './run-view'
import { EMPTY_STATE, nextState, observeHrMax, windowStart, type HrMaxObservation, type HrMaxState } from './hrmax-observed'

export const HRMAX_STATE_KEY = 'hrmax_state'

export const loadHrMaxState = async (): Promise<HrMaxState> => ({ ...EMPTY_STATE, ...(await getSettingJson<Partial<HrMaxState>>(HRMAX_STATE_KEY)) })

// Recompute the observation from the stored runs, save it (and the "last reported" state, which drives the notice) and
// refresh the profile of the running scope. Returns the observation.
export async function refreshHrMaxObservation(): Promise<HrMaxObservation | null> {
  const today = todayLocal()
  const rows = await db.select({ date: activities.date, maxHr: activities.maxHr, avgHr: activities.averageHr, durationS: activities.durationS })
    .from(activities)
    .where(own(activities, inArray(activities.type, RUN_ACTIVITY_TYPES), isNotNull(activities.maxHr), gte(activities.date, windowStart(today))))
  const obs = observeHrMax(rows, today)
  const [stored, { age, observed: before }, state] = await Promise.all([loadOwnProfile(), loadHrMaxInputs(scopeUserId()), loadHrMaxState()])
  if (JSON.stringify(obs) !== JSON.stringify(before)) await setSettingJson(HRMAX_OBSERVED_KEY, obs)
  const eff = resolveProfile(stored, age, obs)
  const without = resolveProfile(stored, age, null).hrMax
  const next = nextState(state, { value: eff.hrMax, source: eff.hrMaxSource }, without, today)
  // Only the fields this refresh decides, merged in one statement: a "dismiss" the runner clicks meanwhile survives.
  const patch: Partial<HrMaxState> = {}
  if (JSON.stringify(next.reported) !== JSON.stringify(state.reported)) patch.reported = next.reported
  if (JSON.stringify(next.notice) !== JSON.stringify(state.notice)) patch.notice = next.notice
  if (Object.keys(patch).length) await mergeSettingJson(HRMAX_STATE_KEY, patch)
  currentScope().profile = eff
  return obs
}

// After an intake step: never fails it (the observation is a refinement, the activities are already stored).
export async function refreshHrMaxSafe(): Promise<void> {
  try { await refreshHrMaxObservation() } catch (err) { console.error('[hrmax] refresh failed:', err instanceof Error ? err.name : 'unknown') }
}
