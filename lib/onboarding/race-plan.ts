// The race form of the onboarding's goal step: which methods fit a distance and a date, and what stands in the way of a
// plan. Every problem says why and names at least one way out, so nobody gets stuck here. Pure.
import { format, parseISO } from 'date-fns'
import { earliestRace } from '@/lib/plan/generator/skeleton'
import type { DraftFix } from '@/lib/plan/generator/draft'
import { RUN_DAY_RULES, compareFit, tooFewDays, type RunDaysFit } from '@/lib/plan/generator/run-days'
import type { Distance } from '@/lib/plan/methodology/schema'

export const RACE_KINDS = [['half', 'Halbmarathon'], ['marathon', 'Marathon'], ['10k', '10 km']] as const
export type RaceKind = (typeof RACE_KINDS)[number][0]          // the same ids as the generator's distances
export const isRaceKind = (k: string): k is RaceKind => RACE_KINDS.some(([x]) => x === k)

export interface MethodOption { id: string; name: string; summary: string; distances: string[]; taperWeeks: Partial<Record<Distance, number>>; fit: RunDaysFit & { longMinutes: number }; own?: unknown }
export interface MethodFit { id: string; name: string; summary: string; from: string; fits: boolean; note: string | null }   // from = earliest race date

// The book methods of a distance, the one that suits the run days best first. runmate's own base method joins them where
// there is no book (10 km) and with few run days, if the account may use it. Every method adapts to the days (`note`).
export function methodsFor(all: MethodOption[], kind: RaceKind, start: string, date: string, ownAllowed: boolean): MethodFit[] {
  const fitting = all.filter((m) => m.distances.includes(kind) && m.taperWeeks[kind])
  const book = fitting.filter((m) => !m.own)
  const few = fitting.some((m) => m.fit.days <= RUN_DAY_RULES.ownMethodUpTo)
  const list = !ownAllowed ? book : !book.length || few ? [...book, ...fitting.filter((m) => m.own)] : book
  return list.sort((a, b) => compareFit(a.fit, b.fit)).map((m) => {
    const from = earliestRace(m.taperWeeks[kind]!, start)
    return { id: m.id, name: m.own ? 'runmate-Grundmethode' : m.name, summary: m.own ? 'Ausgewogene Werte aus den runmate-Recherchen, ohne Buchvorlage.' : m.summary, from, fits: !date || date >= from, note: m.fit.text }
  })
}

// The method to calculate with: the picked one, else the best that fits the date, else the best one (the generator then says
// from which date on it works).
export const methodFor = (methods: MethodFit[], picked: string): MethodFit | undefined =>
  methods.find((m) => m.id === picked && m.fits) ?? methods.find((m) => m.fits) ?? methods[0]

export interface Problem { text: string; fixes: DraftFix[] }
export const dmy = (d: string) => format(parseISO(d), 'd.M.yyyy')

// What makes a plan for this race impossible before anything is sent; null = go ahead.
// `days`: the runner's run days; `tenK`: a 10-km plan is open to this account.
export function raceProblem(i: { kind: RaceKind; date: string; start: string; methods: MethodFit[]; days: number; tenK: boolean }): Problem | null {
  const label = RACE_KINDS.find(([k]) => k === i.kind)![1]
  if (!i.methods.length) return { text: `Für ${label} gibt es in deinem Zugang noch keine Trainingsmethode. Wähle eine andere Distanz oder starte ohne Ziel.`, fixes: ['race', 'base'] }
  const few = tooFewDays(i.kind, i.days)
  if (few) return { text: few, fixes: ['runDays', ...(i.tenK && i.kind !== '10k' ? ['distance' as const] : []), 'base'] }
  // Too close is answered by the generator: it knows a date that works for this runner, not only for the method.
  if (i.date && i.date < i.start) return { text: `Das Rennen liegt vor dem ersten Trainingstag (${dmy(i.start)}). Wähle ein späteres Rennen oder starte mit der Grundlage.`, fixes: ['race', 'base'] }
  return null
}
