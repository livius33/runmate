// The first test run through the engine route: it writes the new paces into the stored plan once, keeps the runner's own
// edits, and does nothing before the test. DB = the pg-proxy fake.
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { activities } from '@/lib/db/schema'
import { listMethodologies } from '@/lib/plan/methodology/load'
import { generateDraft, type Draft } from '@/lib/plan/generator/draft'
import { freezeDraft } from '@/lib/plan/generator/freeze'
import { measureInputs } from '@/lib/plan/generator/inputs'
import type { AthleteProfile } from '@/lib/plan/athlete-profile'
import type { SeasonGoal } from '@/lib/season/goals'
import type { TrainingBlock } from '@/lib/plan/types'
import { registerBuiltInBlocks } from '@/lib/plan/blocks'
import { rowOf, useFakeDb, type Query } from '../scope/fake-db'

let user = 0
vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: `user_t${user}` }) }))
vi.useFakeTimers({ toFake: ['Date'] })
registerBuiltInBlocks([])                                     // the example plan covers the same months

const PROFILE: AthleteProfile = {
  v: 1, age: 34, weightKg: null, heightCm: null, experience: null, weeklyKm: 40, longestRunKm: 14, availableDays: [1, 2, 4, 6, 7], longRunDay: 7, qualityDays: [2, 4], kbDays: [], restDay: 3,
  maxKmWeekday: null, maxKmWeekend: null, fitnessMethod: null, thresholdPaceS: null, fiveKS: null, savedAt: null,
}
const goal: SeasonGoal = { id: 'g', kind: 'half', priority: 'A', name: 'Lauf', date: '2027-04-04', confirmed: true, distanceKm: null, goalS: null, loops: null }
const m = listMethodologies().valid.find((x) => x.id === 'daniels-half')!
const block = freezeDraft(generateDraft({ goal, template: m.params, start: '2026-11-23', profile: PROFILE, measured: measureInputs({ runs: [], plan: [], weeks: [], today: '2026-11-18', start: '2026-11-23', distance: 'half', profile: PROFILE }) }) as Draft, goal, m.meta.name, m.params)
const test = block.sessions.find((s) => s.testKm)!, later = block.sessions.find((s) => s.pace && s.date > block.openTest!)!

const store = new Map<string, string>()
let runs: unknown[][] = []
const read = <T>(k: string) => JSON.parse(store.get(k) ?? 'null') as T
const fake = useFakeDb((q: Query) => {
  if (/^insert into "settings"/.test(q.sql)) { store.set(String(q.params[1]), String(q.params[2])); return [] }
  if (/^update "settings"/.test(q.sql)) { const [value, , key, old] = q.params.map(String); if (store.get(key) !== old) return []; store.set(key, value); return [[key]] }
  if (/^select .* from "settings"/.test(q.sql)) { const keys = q.params.slice(1).map(String); return [...store].filter(([k]) => keys.includes(k)).map(([k, v]) => (/select "value"/.test(q.sql) ? [v] : [k, v])) }
  if (/^select .* from "activities"/.test(q.sql)) return runs
  return []
})
afterAll(() => { fake.restore(); vi.useRealTimers() })
const own = { ...later, pace: '3:33', notes: '1 ein → 2 km @ 3:33 → 1 aus' }
beforeEach(() => {
  user++; store.clear(); runs = []; delete process.env.BILLING_ENABLED
  store.set('season_goals', JSON.stringify({ v: 2, goals: [goal] })); store.set('athlete_profile', JSON.stringify(PROFILE))
  store.set('plan_blocks', JSON.stringify({ v: 1, blocks: [{ block, draftId: 'd', liveAt: '2026-11-18T08:00:00Z', choice: { templateId: 'daniels-half', overrides: {} } }] }))
  store.set('plan_overrides', JSON.stringify({ [later.date]: own }))
})
const { POST } = await import('@/app/api/running/plan-engine/route')
const engine = async () => (await POST()).json()
const stored = () => read<{ blocks: { block: TrainingBlock }[] }>('plan_blocks').blocks[0].block
const testRun = (paceS: number) => {
  const km = test.testKm! + 2, splits = Array.from({ length: km }, (_, i) => ({ km: i + 1, distM: 1000, movingS: i && i < km - 1 ? paceS : 400, paceS: i && i < km - 1 ? paceS : 400, hr: null, gainM: 0, cadence: null }))
  return rowOf(activities, { id: 't', userId: `user_t${user}`, date: test.date, type: 'Run', name: 'Test', distanceM: km * 1000, durationS: 400 * 2 + paceS * test.testKm!, averagePaceSPerKm: 350, metricsJson: JSON.stringify({ splits }) } as never)
}

describe('Testlauf im gespeicherten Plan', () => {
  it('vor dem Test bleibt alles stehen', async () => {
    vi.setSystemTime(new Date(`${test.date}T06:00:00Z`))
    const s = await engine()
    expect([s.retuned, stored()]).toEqual([undefined, block])
  })
  it('nach dem Test: neue Tempi im Block, ein Eintrag, eigene Änderung bleibt; der zweite Aufruf ändert nichts mehr', async () => {
    vi.setSystemTime(new Date(`${test.date}T18:00:00Z`)); runs = [testRun(300)]
    const s = await engine(), b = stored()
    expect(s.retuned).toBe(true)
    expect(b.openTest).toBeUndefined()
    expect(b.paces!.threshold).not.toBe(block.paces!.threshold)
    expect(b.sessions.find((x) => x.date === later.date)!.pace).toBe(b.paces![later.zone!])
    expect(read<Record<string, { pace: string }>>('plan_overrides')[later.date].pace).toBe('3:33')
    expect(s.log.filter((c: { rule: string }) => c.rule === 'first-test')).toHaveLength(1)
    const again = await engine()
    expect([again.retuned, stored()]).toEqual([undefined, b])
  })
})
