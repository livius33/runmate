// The goal time is optional: every method still builds a plan, for an estimated time that is named as an estimate.
import { describe, expect, it } from 'vitest'
import { listMethodologies, listOwnBases } from '@/lib/plan/methodology/load'
import { GOAL_DISTANCE, generateDraft, type Draft } from '@/lib/plan/generator/draft'
import { estimateGoal } from '@/lib/plan/generator/goal-estimate'
import { freezeDraft } from '@/lib/plan/generator/freeze'
import { measureInputs, type RunRow } from '@/lib/plan/generator/inputs'
import { rebuild } from '@/lib/plan/rebuild'
import type { AthleteProfile } from '@/lib/plan/athlete-profile'
import { buildProfiles } from '@/lib/onboarding/profile'
import type { SeasonGoal } from '@/lib/season/goals'

const TODAY = '2026-11-18', START = '2026-11-23'
const NEW: AthleteProfile = {
  v: 1, age: 34, weightKg: null, heightCm: null, experience: null, weeklyKm: 40, longestRunKm: 14,
  availableDays: [1, 2, 4, 6, 7], longRunDay: 7, qualityDays: [2, 4], kbDays: [], restDay: 3,
  maxKmWeekday: null, maxKmWeekend: null, fitnessMethod: null, thresholdPaceS: null, fiveKS: null, savedAt: null,
}
const goal = (kind: 'half' | 'marathon' | '10k'): SeasonGoal =>
  ({ id: 'g', kind, priority: 'A', name: 'Frühjahrslauf', date: '2027-04-04', confirmed: true, distanceKm: null, goalS: null, loops: null })
const measure = (profile: AthleteProfile, runs: RunRow[] = [], today = TODAY) =>
  measureInputs({ runs, plan: [], weeks: [], today, start: START, distance: 'half', profile })
const half = listMethodologies().valid.find((m) => m.id === 'daniels-half')!.params
const easyRuns: RunRow[] = ['2026-11-02', '2026-11-05', '2026-11-09', '2026-11-14'].map((date) => ({ date, distanceM: 10000, durationS: 3600 }))

describe('Zielzeit geschätzt', () => {
  it('beste Quelle zuerst: Wettkampf, Rennzeit im Profil, Läufe, vorsichtige Annahme', () => {
    const race = { distanceKm: 10, timeS: 50 * 60, date: '2026-10-04' }
    const paced = { ...NEW, thresholdPaceS: 335 }
    expect(estimateGoal('half', { recentRace: race, runPaceS: 360 }, paced)).toEqual({ goalS: 110 * 60, from: 'race' })
    expect(estimateGoal('half', { recentRace: null, runPaceS: 360 }, paced).from).toBe('profile')
    expect(estimateGoal('half', { recentRace: null, runPaceS: 360 }, { ...NEW, fiveKS: 24 * 60 })).toMatchObject({ from: 'profile' })
    expect(estimateGoal('half', { recentRace: null, runPaceS: 360 }, NEW).from).toBe('runs')
    expect(estimateGoal('half', { recentRace: null, runPaceS: null }, null).from).toBe('assumed')
  })
  it('die Rennzeit aus dem Onboarding kommt für dieselbe Distanz wieder heraus', () => {
    const p = buildProfiles({ hrMax: 188, hrMaxUnknown: false, age: null, hrRest: null, race: { distance: 'half', time: '1:55:00' }, weightKg: null, timezone: null,
      weeklyKm: 40, experience: null, runDays: [1, 2, 4, 6, 7], longRunDay: 7 })
    const s = p.ok ? estimateGoal('half', { recentRace: null }, p.athlete).goalS : 0
    expect(Math.abs(s - 115 * 60)).toBeLessThanOrEqual(60)
  })
  it('Tempo der Läufe: Median ab drei Läufen in 42 Tagen; langsamer als das Lauftempo wird das Rennen nicht', () => {
    expect(measure(NEW, easyRuns).runPaceS).toBe(360)
    expect(measure(NEW, easyRuns.slice(0, 2)).runPaceS).toBeNull()
    expect(measure(NEW, easyRuns, '2027-02-01').runPaceS).toBeNull()
    let last = 0
    for (let pace = 240; pace <= 540; pace += 30) {
      const { goalS } = estimateGoal('half', { recentRace: null, runPaceS: pace }, null)
      expect(goalS / 21.0975).toBeLessThan(pace)
      expect(goalS).toBeGreaterThan(last)
      last = goalS
    }
  })
  it('jede Methode, jede Distanz, ohne jede Zeit: ein Plan mit genau einem Hinweis zur Schätzung', () => {
    for (const kind of ['half', 'marathon', '10k'] as const) {
      const fitting = [...listMethodologies().valid, ...listOwnBases().valid].filter((m) => m.params.distances.includes(GOAL_DISTANCE[kind]!))
      expect(fitting.length).toBeGreaterThan(0)
      for (const m of fitting) {
        const d = generateDraft({ goal: goal(kind), template: m.params, start: START, profile: NEW, measured: measure(NEW) }) as Draft
        expect(d.ok, m.id).toBe(true)
        expect(d.goalFrom, m.id).toBe('assumed')
        expect(d.warnings.filter((w) => w.text.includes('Zielzeit')).map((w) => w.text), m.id).toEqual([expect.stringContaining('vorsichtige Annahme')])
      }
    }
  })
  it('eine eigene Zielzeit bleibt, was sie ist', () => {
    const d = generateDraft({ goal: { ...goal('half'), goalS: 115 * 60 }, template: half, start: START, profile: NEW, measured: measure(NEW) }) as Draft
    expect([d.goalFrom, d.inputs.goalS.value]).toEqual([null, 115 * 60])
    const o = generateDraft({ goal: goal('half'), template: half, start: START, profile: NEW, measured: measure(NEW), overrides: { goalS: 112 * 60 } }) as Draft
    expect([o.goalFrom, o.inputs.goalS.value]).toEqual([null, 112 * 60])
  })
  it('live: der Block hat eine Zeit; ein Neuaufbau behält sie und lässt das Ziel offen', () => {
    const d = generateDraft({ goal: goal('half'), template: half, start: START, profile: NEW, measured: measure(NEW) }) as Draft
    const block = freezeDraft(d, goal('half'), 'Test', half)
    expect(block.race.goalS).toBe(d.inputs.goalS.value)
    const r = rebuild({ block, goal: goal('half'), change: { currentKm: 40 }, template: half, templateLabel: 'Test', oldTemplateLabel: 'Test', profile: NEW, oldProfile: NEW,
      carried: {}, runs: [], plan: block.sessions, weeks: block.weeks, pauses: [], others: [], today: '2026-12-16' })
    expect(r).toMatchObject({ ok: true, goal: { goalS: null }, block: { race: { goalS: block.race.goalS } } })
  })
})
