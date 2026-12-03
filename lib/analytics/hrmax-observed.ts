// HFmax learned from the runner's own runs (research hr-model.md §2.3). Pure: no database (hrmax-store.ts reads the
// rows and keeps the result in settings).
//
// An observed maximum HR is a LOWER BOUND of the true HFmax (one rarely reaches it), so the observation can raise an
// estimate but never lowers an own value. A single optical-sensor spike must not move anything: the value is the
// SECOND-highest daily maximum, so at least two different days have to reach it.

export interface HrMaxObservation {
  value: number        // bpm: second-highest credible daily maximum
  date: string         // 'yyyy-MM-dd' of the run that carries the value
  runs: number         // qualified runs that went into the observation
}

export interface ObservedRun { date: string; maxHr: number | null; avgHr: number | null; durationS: number }

export const OBSERVE = {
  months: 24,          // look-back window
  minDurationS: 600,   // shorter runs: warm-up spikes, auto-lap noise
  minHr: 100,          // below this the "max" is not a maximum effort at all
  maxHr: 220,          // above this: sensor artefact (cadence lock, optical glitch)
  maxOverAvg: 60,      // max more than 60 bpm over the average: a spike, not an effort
  minRuns: 2,
  minDays: 2,
  suggestMargin: 5,    // convention (hr-model.md §2.2): observation ≥ own value + 5 → offer to take it over
} as const

// The cut-off date (inclusive) of the look-back window.
export function windowStart(today: string): string {
  const [y, m, d] = today.split('-').map(Number)
  const dt = new Date(Date.UTC(y - Math.floor(OBSERVE.months / 12), m - 1 - (OBSERVE.months % 12), 1))
  const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate()
  dt.setUTCDate(Math.min(d, last))
  return dt.toISOString().slice(0, 10)
}

// A run's maximum counts only when it is plausible on its own terms (the artefact filters).
export function credibleMax(r: ObservedRun): number | null {
  const { maxHr, avgHr } = r
  if (maxHr == null || !Number.isFinite(maxHr) || avgHr == null || !Number.isFinite(avgHr)) return null
  if (r.durationS < OBSERVE.minDurationS) return null
  if (maxHr < OBSERVE.minHr || maxHr > OBSERVE.maxHr) return null
  if (maxHr > avgHr + OBSERVE.maxOverAvg) return null
  return maxHr
}

// Runs of the last 24 months → the observation, or null (fewer than 2 qualified runs on 2 different days).
export function observeHrMax(runs: readonly ObservedRun[], today: string): HrMaxObservation | null {
  const from = windowStart(today)
  const byDay = new Map<string, number>()
  let n = 0
  for (const r of runs) {
    if (r.date < from || r.date > today) continue
    const m = credibleMax(r)
    if (m == null) continue
    n++
    byDay.set(r.date, Math.max(byDay.get(r.date) ?? 0, m))
  }
  if (n < OBSERVE.minRuns || byDay.size < OBSERVE.minDays) return null
  // Highest first; ties on the later day, so "Lauf vom …" names the most recent one.
  const days = [...byDay].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))
  const [date, value] = days[1]
  return { value, date, runs: n }
}

// An own value far below what the runs show: offer the observation (never applied on its own).
export function suggestHrMax(ownValue: number | null | undefined, obs: HrMaxObservation | null, dismissedAt: number | null = null): HrMaxObservation | null {
  if (ownValue == null || !obs) return null
  if (obs.value < ownValue + OBSERVE.suggestMargin) return null
  if (dismissedAt != null && obs.value <= dismissedAt) return null
  return obs
}

// What the user was last told: the effective HFmax and where it came from, a pending notice about a change, and the
// observed value of a suggestion they declined (it comes back only when the runs show more).
export interface HrMaxState {
  reported: { value: number; source: string } | null
  notice: { from: number; to: number; at: string } | null
  suggestionDismissed: number | null
}
export const EMPTY_STATE: HrMaxState = { reported: null, notice: null, suggestionDismissed: null }

// After new runs: the new state. `without` = the effective value without any observation (age estimate or default),
// the "before" of the very first observation. A notice only for changes that involve the runs; an own value never
// changes by itself.
export function nextState(prev: HrMaxState | null, eff: { value: number; source: string }, without: number, at: string): HrMaxState {
  const base = prev ?? EMPTY_STATE
  const before = base.reported ?? { value: without, source: 'fallback' }
  let notice = base.notice
  if (eff.source === 'own') notice = null
  else if (eff.value !== before.value && (eff.source === 'runs' || before.source === 'runs')) {
    // An unread note keeps its "from": two changes in a row read "180 → 192", not "185 → 192". Back at the old value: no note.
    const from = base.notice?.from ?? before.value
    notice = from === eff.value ? null : { from, to: eff.value, at }
  }
  return { ...base, reported: { value: eff.value, source: eff.source }, notice }
}
