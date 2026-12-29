// Nothing known about the runner's pace: two weeks by feel, a test run, then the plan gets its paces from the test.
import { addDays, format, parseISO } from 'date-fns'
import { describe, expect, it } from 'vitest'
import { listMethodologies, listOwnBases } from '@/lib/plan/methodology/load'
import { generateDraft, type Draft } from '@/lib/plan/generator/draft'
import { assumedVdot } from '@/lib/plan/generator/goal-estimate'
import { freezeDraft } from '@/lib/plan/generator/freeze'
import { fastestStretch, retune, testResult } from '@/lib/plan/generator/retune'
import { measureInputs } from '@/lib/plan/generator/inputs'
import { paceAt, raceTime } from '@/lib/plan/generator/vdot'
import { SavedSession } from '@/lib/plan/override-schema'
import { checkPace, type DatedRun } from '@/lib/plan/pace-check'
import { fmtPace } from '@/lib/plan/generator/paces'
import { paceToS } from '@/lib/plan/format'
import type { AthleteProfile } from '@/lib/plan/athlete-profile'
import { registerLiveBlocks } from '@/lib/plan/blocks'
import { EMPTY_ENGINE, runEngine } from '@/lib/plan/engine'
import type { SeasonGoal } from '@/lib/season/goals'

const TODAY = '2026-11-18', START = '2026-11-23'
const P: AthleteProfile = {
  v: 1, age: 34, weightKg: null, heightCm: null, experience: null, weeklyKm: 40, longestRunKm: 14, availableDays: [1, 2, 4, 6, 7], longRunDay: 7, qualityDays: [2, 4], kbDays: [], restDay: 3,
  maxKmWeekday: null, maxKmWeekend: null, fitnessMethod: null, thresholdPaceS: null, fiveKS: null, savedAt: null,
}
const goal = (kind: 'half' | 'marathon' | '10k'): SeasonGoal => ({ id: 'g', kind, priority: 'A', name: 'Lauf', date: '2027-04-04', confirmed: true, distanceKm: null, goalS: null, loops: null })
const all = [...listMethodologies().valid, ...listOwnBases().valid]
const make = (kind: 'half' | 'marathon' | '10k', id: string, profile = P, goalS: number | null = null) => {
  const m = all.find((x) => x.id === id)!, g = { ...goal(kind), goalS }
  const d = generateDraft({ goal: g, template: m.params, start: START, profile, measured: measureInputs({ runs: [], plan: [], weeks: [], today: TODAY, start: START, distance: kind, profile }) }) as Draft
  return { d, m, block: freezeDraft(d, g, m.meta.name, m.params) }
}
const cases = all.flatMap((m) => m.params.distances.map((k) => [m.id, k] as const))
const run = (date: string, splits: number[]): DatedRun => ({ id: date, date, km: splits.length, paceS: Math.round(splits.reduce((a, b) => a + b, 0) / splits.length), avgHr: null, splitPacesS: splits })

describe('erste zwei Wochen nach Gefühl', () => {
  it.each(cases)('%s %s: kein Tempo in Woche 1 und 2, genau ein Testlauf, danach Tempi mit Zone', (id, kind) => {
    const { d, block } = make(kind as 'half', id)
    expect(d.ok).toBe(true)
    const until = d.days.weeks[2].start, s = d.workouts.sessions
    expect(s.filter((x) => x.date < until && (x.pace || /@ \d/.test(x.notes ?? '')))).toEqual([])
    const tests = s.filter((x) => x.testKm)
    expect(tests).toHaveLength(1)
    expect(tests[0].date >= d.days.weeks[1].start && tests[0].date < until).toBe(true)
    expect(block.openTest).toBe(tests[0].date)
    for (const x of s.filter((y) => y.pace && y.type !== 'race')) expect(block.paces![x.zone!], x.title).toBe(x.pace)
  })
  it('mit Zielzeit oder bekannter Rennzeit bleibt alles wie bisher', () => {
    for (const { d, block } of [make('half', 'daniels-half', P, 115 * 60), make('half', 'daniels-half', { ...P, thresholdPaceS: 335 })]) {
      expect(d.workouts.sessions.some((x) => x.testKm || x.feel)).toBe(false)
      expect(block.openTest).toBeUndefined()
    }
  })
  it('Annahme: mehr km heißt schneller, älter und Neuling langsamer', () => {
    const v = (o: Partial<AthleteProfile>) => assumedVdot({ ...P, ...o })
    let last = 0
    for (let km = 0; km <= 200; km += 5) { expect(v({ weeklyKm: km })).toBeGreaterThanOrEqual(last); last = v({ weeklyKm: km }) }
    expect(v({ age: 70 })).toBeLessThan(v({ age: 40 }))
    expect(v({ experience: 'novice', weeklyKm: 80 })).toBeLessThan(v({ weeklyKm: 80 }))
    expect(assumedVdot(null)).toBeGreaterThan(20)
  })
  it('ein Lauf nach Gefühl hat kein Ziel, das man verfehlt; die Felder überstehen das Speichern', () => {
    const t = make('half', 'daniels-half').d.workouts.sessions.find((x) => x.testKm)!
    expect(checkPace(t, run(t.date, [300, 240, 240, 240, 320])).verdict).toBe('im Ziel')
    expect(SavedSession.parse(t)).toMatchObject({ testKm: t.testKm, feel: true })
  })
})

describe('Testlauf setzt die Tempi', () => {
  it('schnellster zusammenhängender Abschnitt', () => {
    expect(fastestStretch([360, 300, 290, 310, 200], 3)).toBeCloseTo((290 + 310 + 200) / 3)
    expect(fastestStretch([360], 2)).toBeNull()
  })
  it.each(cases)('%s %s: Tempi passen zum Test, Tage und km bleiben, Vergangenes auch', (id, kind) => {
    const { block, m } = make(kind as 'half', id), v = 45
    const test = block.sessions.find((x) => x.testKm)!, p = raceTime(v, test.testKm! * 1000) / test.testKm!
    const today = test.date, runs = [run(test.date, [400, ...Array(test.testKm!).fill(p), 420])]
    const result = testResult({ block, sessions: block.sessions, runs, today })!
    expect(result.from).toBe('test')
    const r = retune({ block, result, template: m.params, distance: kind, profile: P, today })
    expect(Math.abs(paceToS(r.block.paces!.easy) / paceAt(v, 0.66) - 1)).toBeLessThan(0.08)
    expect(r.block.openTest).toBeUndefined()
    expect(r.block.sessions.map((s) => [s.date, s.type, s.km, s.title])).toEqual(block.sessions.map((s) => [s.date, s.type, s.km, s.title]))
    for (const s of r.block.sessions.filter((x) => x.pace && x.type !== 'race')) { expect(s.pace).toBe(r.block.paces![s.zone!]); expect(s.notes).toContain(`@ ${s.pace}`) }
    expect(r.block.rules.join(' ')).toContain(`Renntempo ${fmtPace(r.block.race.goalPaceS)}/km`)
    // An edit with the plan's pace follows, a pace of the runner's own stays.
    const s = block.sessions.find((x) => x.pace && x.type !== 'race')!, own = { ...s, pace: '3:33' }
    expect(r.edits({ [s.date]: s })[s.date].pace).toBe(r.block.paces![s.zone!])
    expect(r.edits({ [s.date]: own })[s.date]).toEqual(own)
    expect(testResult({ block: r.block, sessions: r.block.sessions, runs, today })).toBeNull()
  })
  it('der lockere Lauf vom Vortag ist nie der Test; ein vorgezogener Test zählt, wenn der Tag ohne Lauf vorbei ist', () => {
    const { block } = make('half', 'daniels-half'), t = block.openTest!, at = (n: number) => format(addDays(parseISO(t), n), 'yyyy-MM-dd')
    const km = block.sessions.find((x) => x.testKm)!.testKm!, ask = (today: string, runs: DatedRun[]) => testResult({ block, sessions: block.sessions, runs, today })
    const easy = run(at(-1), Array(9).fill(400)), early = run(at(-1), [420, 420, ...Array(km).fill(300), 430, 430])
    for (const n of [0, 1, 2, 5]) expect(ask(at(n), [easy])).toBeNull()
    expect(ask(t, [early])).toBeNull()
    expect(ask(at(2), [early])).toMatchObject({ from: 'test' })
    expect(ask(at(2), [early, run(t, Array(8).fill(330))])!.text).toContain('5:30/km')
  })
  it('wer lange nach Plan läuft, behält ohne Test seine Tempi', () => {
    const { block, d } = make('half', 'daniels-half'), e = Math.round(d.paces.paces.easy)
    const runs = ['2026-11-24', '2026-11-26', '2026-11-28'].map((x) => run(x, [e, e, e, e]))
    const result = testResult({ block, sessions: block.sessions, runs, today: '2026-12-25' })!
    expect(Math.abs(result.goalS / block.race.goalS - 1)).toBeLessThan(0.02)
  })
  it('Müdigkeit nimmt den Testlauf nicht weg: ohne ihn bleiben die Tempi geraten', () => {
    const { block } = make('half', 'daniels-half'), test = block.openTest!
    registerLiveBlocks([block])
    const { state } = runEngine({ today: test, at: `${test}T06:00:00Z`, manual: {}, state: EMPTY_ENGINE, runs: [], fitness: { tsb: -60, acwr: null }, syncedThrough: test, pauses: [] })
    registerLiveBlocks([])
    expect(state.overrides[test]).toBeUndefined()
  })
  it('ohne Test: erst warten, dann zählen die Läufe seit dem Start; ohne Läufe bleibt es offen', () => {
    const { block } = make('half', 'daniels-half'), ask = (today: string, runs: DatedRun[]) => testResult({ block, sessions: block.sessions, runs, today })
    const easy = ['2026-11-24', '2026-11-26', '2026-11-28'].map((d) => run(d, [380, 380, 380, 380]))
    expect(ask('2026-12-10', easy)).toBeNull()
    expect(ask('2026-12-25', easy)).toMatchObject({ from: 'runs' })
    expect(ask('2026-12-25', easy.slice(1))).toBeNull()
    expect(ask(block.openTest!, [run(block.openTest!, Array(8).fill(900))])).toBeNull()
  })
})
