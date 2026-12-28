// One planned-km sum for Plan (Rennbereitschaft) and Analyse (Fortschritt): the demo athlete has a sick week and engine
// changes, so the original week targets and the plan as it applies now differ.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DEMO_PROFILE, DEMO_USER_ID } from '@/lib/demo/athlete'
import { builtInBlocks, registerBuiltInBlocks } from '@/lib/plan/blocks'
import { effectiveSessions } from '@/lib/plan/effective'
import { plannedKmToDate } from '@/lib/plan/planned-km'
import { blockProgress, type ProgressRun } from '@/lib/analytics/progress'
import { RUN_ACTIVITY_TYPES } from '@/lib/analytics/run-view'
import { raceReadiness } from '@/lib/insights/readiness'
import { racePrediction } from '@/lib/insights/prediction'
import type { EngineState } from '@/lib/plan/engine'
import type { Pause } from '@/lib/plan/pause'
import type { PlanSession } from '@/lib/plan/types'

const saved = builtInBlocks()
beforeAll(() => registerBuiltInBlocks([]))
afterAll(() => registerBuiltInBlocks(saved))

describe('plannedKmToDate', () => {
  const s = (date: string, type: PlanSession['type'], km?: number): PlanSession => ({ date, type, km, title: '' })
  const list = [s('2026-12-20', 'easy', 9), s('2026-12-21', 'easy', 8), s('2026-12-22', 'rest', 5), s('2026-12-23', 'race', 10), s('2026-12-24', 'long', 20.5), s('2026-12-25', 'easy', 6)]
  it('zählt ab Blockbeginn, ohne Ruhe und Rennen; heute erst nach dem Lauf', () => {
    expect(plannedKmToDate(list, { from: '2026-12-21', today: '2026-12-24', ranToday: false })).toBe(8)
    expect(plannedKmToDate(list, { from: '2026-12-21', today: '2026-12-24', ranToday: true })).toBe(28.5)
    expect(plannedKmToDate([], { from: '2026-12-21', today: '2026-12-24', ranToday: true })).toBe(0)
  })
})

describe('Plan und Analyse nennen dieselbe Zahl', () => {
  it.each(['2026-12-21', '2026-12-25', '2026-12-27'])('Demo-Athlet am %s', async (today) => {
    const { runAsUser } = await import('@/lib/server/scope')
    const { generateDemo } = await import('@/lib/demo/generate')
    await runAsUser(DEMO_USER_ID, async () => {
      const d = generateDemo(today)
      const sessions = effectiveSessions({}, (d.settings.plan_engine as EngineState).overrides, { pauses: d.settings.plan_pauses as Pause[], today })
      const runs: ProgressRun[] = d.activities.filter((a) => RUN_ACTIVITY_TYPES.includes(a.type))
        .map((a) => ({ id: a.id!, date: a.date, km: Math.round(a.distanceM / 100) / 10, paceS: a.averagePaceSPerKm ?? null, avgHr: a.averageHr ?? null, type: 'Locker', splits: [] }))
      const dated = runs.map((r) => ({ id: r.id, date: r.date, km: r.km, paceS: r.paceS, avgHr: r.avgHr, splitPacesS: [], splitHrs: [] }))
      const analyse = blockProgress({ block: d.block, sessions, runs, today }).volume
      const plan = raceReadiness({ today, sessions, runs: dated, prediction: racePrediction({ today, sessions, runs: dated }), fitness: [], acwr: null }).lines.find((l) => l.label === 'Umfang')!
      const numbers = (t: string) => t.match(/[\d,]+ von [\d,]+ geplanten km/)?.[0]
      expect(numbers(analyse.text)).toBeTruthy()
      expect(numbers(analyse.text)).toBe(numbers(plan.text))
      expect(analyse.tone).toBe(plan.tone === 'ok' ? 'good' : plan.tone)
      expect(analyse.text).toContain('Der Plan wurde angepasst, ursprünglich waren es ')
    }, { profile: DEMO_PROFILE })
  })
})
