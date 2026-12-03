// The one place that decides whether a plan gets the beginner safeguards. Pure.
//
// novice = the runner says "Einsteiger" OR the base volume (mean of the last 4 weeks, `currentKm` of the skeleton) is
// below NOVICE_BASE_KM per week. Three places act on it, all through this function: the peak (skeleton.ts: over-base
// factor and weekly growth), the recovery-week rhythm (skeleton.ts: every 3rd week) and the runs-per-week cap including
// the key-session cap that follows from it (days.ts).
//
// Why two regimes only: methodologies/research/experience-levels.md — the evidence separates "novice" from "everyone
// else" at best; a four-step ladder (intermediate/advanced/elite) would be convention dressed as science. Those three
// labels therefore produce identical plans on purpose; do not add differences between them without new evidence
// (tests/plan/novice.test.ts pins this).
import type { Experience } from './athlete-profile'

export const NOVICE_BASE_KM = 20   // weekly km below which the safeguards apply whatever the label says (peak-and-recovery.md 1.3)

export function isNovice(profile: { experience?: Experience | null } | null | undefined, baseKm: number): boolean {
  return profile?.experience === 'novice' || baseKm < NOVICE_BASE_KM
}
