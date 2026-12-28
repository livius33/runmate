// Planned km up to today, one rule for every page (Rennbereitschaft on Plan, Fortschritt on Analyse): the sessions as
// they apply now, after pauses, engine changes and edits. The race is not training volume. Today counts once it is run:
// nobody is behind plan before the day's run. Pure.
import type { PlanSession } from './types'

export function plannedKmToDate(sessions: PlanSession[], { from, today, ranToday }: { from: string; today: string; ranToday: boolean }): number {
  const km = sessions
    .filter((s) => s.date >= from && s.type !== 'race' && s.type !== 'rest' && (s.date < today || (s.date === today && ranToday)))
    .reduce((t, s) => t + (s.km ?? 0), 0)
  return Math.round(km * 10) / 10
}

// Share of the planned km that counts as on plan / slightly below; less is clearly below.
export const VOLUME_OK = 0.9
export const VOLUME_WARN = 0.75
