// Fits a methodology template to the runner's run days (week-layout.md 1.4). The books are written for 6–7 runs a week;
// with fewer days the method changes, not the runner: the long run takes a larger share, the peak is what these days can
// carry without oversized runs, and medium-long runs give way to the real key sessions. The generator keeps the number of
// key sessions (runs − 2) and the size of the other runs itself (days.ts). Pure.
import type { Distance, Methodology } from '../methodology/schema'
import { SAFETY } from '../methodology/safety'
import type { AthleteProfile } from '../athlete-profile'
import { availableRunDays } from './days'
import { longLimitKm } from './low-volume'

export const RUN_DAY_RULES = {
  longShare: { 2: 0.4, 3: 0.4, 4: 0.33, 5: 0.3 } as Record<number, number>,   // smallest long-run share per number of run days
  noMediumLongUpTo: 4,       // with so few runs every run is long already: a key slot is for real quality
  ownMethodUpTo: 4,          // from here runmate's own method is offered next to the books (lib/onboarding/race-plan.ts)
}

const SLOTS = ['threshold', 'tempo', 'marathon_pace', 'half_marathon_pace', 'progression', 'intervals_vo2', 'hills']
const PHASES = ['base', 'build', 'peak', 'taper'] as const

// Fewest run days per race distance: with two, the long run is half of the week or more, too much for 21 or 42 km.
export const MIN_RACE_DAYS: Record<Distance, number> = { '10k': 2, half: 3, marathon: 3 }
const RACE: Record<Distance, string> = { '10k': '10 km', half: 'einen Halbmarathon', marathon: 'einen Marathon' }

// Why these run days are too few for the distance and what helps, or null.
export function tooFewDays(distance: Distance, days: number): string | null {
  const min = MIN_RACE_DAYS[distance]
  if (days >= min) return null
  return `Für ${RACE[distance]} brauchst du mindestens ${min} Lauftage pro Woche, in deinem Profil ${days === 1 ? 'ist es einer' : `sind es ${days}`}. Mit so wenigen Läufen müsste ein einzelner Lauf zu viel der Woche tragen. Nimm einen Lauftag dazu${distance === '10k' ? '' : ', wähle 10 km'} oder starte ohne Ziel.`
}

export interface RunDaysFit {
  days: number               // the runner's run days
  bookRuns: number           // what the template is written for
  loss: number               // how much of the method the days cost; 0 = as written. Orders the methods.
  text: string | null        // what changes, in German; null = nothing
}

export function runDaysFit(t: Methodology, profile: AthleteProfile | null): RunDaysFit {
  const days = availableRunDays(profile).length
  const bookRuns = t.week.runs
  if (days >= bookRuns) return { days, bookRuns, loss: 0, text: null }
  const keys = Math.max(t.week.key_sessions.build, t.week.key_sessions.peak)
  const left = Math.max(0, Math.min(keys, days - 2))
  const few = t.week.few_runs
  const longer = few && days <= few.up_to && few.long_run_max_km > t.week.long_run.max_km
  const change = days >= 5 ? 'weniger lockere Läufe, die harten Einheiten bleiben'
    : days === 4 ? `${left === 1 ? 'eine harte Einheit' : 'zwei harte Einheiten'}, ein lockerer Lauf und der Longrun, der mehr Gewicht bekommt`
      : days === 3 ? 'eine harte Einheit mit wechselndem Inhalt, ein kürzerer lockerer Lauf und der Longrun, der mehr Gewicht bekommt'
        : 'ein lockerer Lauf und der Longrun, ohne harte Einheit'
  return {
    days, bookRuns, loss: bookRuns - days + (keys - left),
    text: `An deine ${days} Lauftage angepasst (im Original ${bookRuns} Läufe): ${change}.${longer ? ` Der Longrun darf bis ${few.long_run_max_km} statt ${t.week.long_run.max_km} km wachsen.` : ''}`,
  }
}

// The template as this runner's days need it. `longPaceS` (s/km) turns the long run's time limit into km.
export function fitToRunDays(t: Methodology, profile: AthleteProfile | null, longPaceS: number, distance: Distance): Methodology {
  const days = availableRunDays(profile).length
  if (days >= t.week.runs || days < 2) return t
  const long = { ...t.week.long_run }
  const few = t.week.few_runs
  if (few && days <= few.up_to) long.max_km = Math.max(long.max_km, few.long_run_max_km)
  long.share = Math.max(long.share, RUN_DAY_RULES.longShare[days] ?? 0)
  // The most km a week can hold while the long run keeps its limits and its share. The limit is the runner's own
  // (longLimitKm): the book's 110 minutes held a slow runner at 25 km a week for a whole half-marathon plan.
  const carried = Math.floor(Math.min(longLimitKm(distance, long, longPaceS), SAFETY.longRunKmMax) / long.share)
  const workouts = { ...t.workouts }
  if (days <= RUN_DAY_RULES.noMediumLongUpTo) {
    for (const p of PHASES) if (workouts[p].some((w) => SLOTS.includes(w.kind))) workouts[p] = workouts[p].filter((w) => w.kind !== 'medium_long')
  }
  return {
    ...t,
    week: { ...t.week, long_run: long },
    volume: { ...t.volume, peak: { ...t.volume.peak, max_km: Math.min(t.volume.peak.max_km ?? Infinity, carried) } },
    workouts,
  }
}

// Methods that lose least on these days first; equal ones by the longer long run when it carries the week (≤ 3 days).
export function compareFit(a: { loss: number; days: number; longMinutes: number }, b: { loss: number; days: number; longMinutes: number }): number {
  return a.loss - b.loss || (a.days <= 3 ? b.longMinutes - a.longMinutes : 0)
}
