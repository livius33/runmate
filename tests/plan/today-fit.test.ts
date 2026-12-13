// "Heute anpassen" (research today-fit.md): time, body and heat change today's session, never upwards.
import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { applyFit, fitToday, heatSlowdownS, sessionSeconds, type Body } from '@/lib/plan/today-fit'
import { effectiveSessions, isHard, z2State } from '@/lib/plan/effective'
import { SavedOverrides } from '@/lib/plan/override-schema'
import { sessionStructure, totalKm } from '@/lib/plan/structure'
import { allSessions } from '@/lib/plan/blocks'
import { paceToS, qualityKm } from '@/lib/plan/format'
import type { PlanSession } from '@/lib/plan/types'

const D = '2026-10-06'
const tempo: PlanSession = { date: D, type: 'tempo', km: 17, title: 'Schwelle', key: true, pace: '4:15', notes: '3 ein → 2 × 5 km @ 4:15 (1 km Trab) → 3 aus. Nur auf erholten Beinen.' }
const vo2: PlanSession = { date: D, type: 'intervals', km: 11, title: 'Intervalle', key: true, pace: '3:55', notes: '3,5 ein → 5 × 1 km @ 3:55 (0,5 km Trab) → 0,5 aus.' }
const easy: PlanSession = { date: D, type: 'easy', km: 12, title: 'Locker' }
const long: PlanSession = { date: D, type: 'long', km: 30, title: 'Langer Lauf', key: true, pace: '4:23', notes: '10 locker → 15 km @ 4:23 → 5 ausrollen. Verpflegung üben.' }

describe('Zeit', () => {
  it('kürzt zuerst Ein- und Auslaufen, der Block bleibt', () => {
    const f = fitToday(tempo, { minutes: 75 })
    const st = sessionStructure(f.session)!
    expect([st.reps, st.repKm, st.pace]).toEqual([2, 5, '4:15'])
    expect(f.session.km!).toBeLessThan(17)
    expect(f.minutes!).toBeLessThanOrEqual(75)
    expect(f.why[0]).toContain('ganze Block bleibt')
  })
  it('kürzt danach den Block, das Tempo bleibt', () => {
    const f = fitToday(tempo, { minutes: 45 })
    const st = sessionStructure(f.session)!
    expect(st.pace).toBe('4:15')
    expect(st.reps * st.repKm).toBeGreaterThanOrEqual(2)
    expect(st.reps * st.repKm).toBeLessThan(10)
    expect(f.minutes!).toBeLessThanOrEqual(45)
  })
  it('macht ohne sinnvollen Block einen lockeren Lauf, der sich zurückschalten lässt', () => {
    const f = fitToday(tempo, { minutes: 20 })
    expect(f.session.type).toBe('easy')
    const shown = effectiveSessions(applyFit({}, D, f)).find((s) => s.date === D)
    expect(z2State(shown, D)).toBe('z2')
    expect(f.session.was).toMatchObject({ km: 17, pace: '4:15' })
  })
  it('rät beim stark gekürzten langen Lauf zum Verschieben', () => {
    expect(fitToday(long, { minutes: 60 }).advice).toBe('move')
    expect(fitToday({ ...long, test: 'Generalprobe' }, { minutes: 60 })).toMatchObject({ changed: false, advice: 'move' })
  })
  it('ändert nichts, wenn die Zeit reicht', () => {
    expect(fitToday(easy, { minutes: 120 })).toMatchObject({ changed: false, why: ['Passt so, wie es im Plan steht.'] })
  })
})

describe('Körper', () => {
  it('schwere Beine: hart wird locker und kürzer, locker wird kürzer', () => {
    const f = fitToday(vo2, { body: 'heavy' })
    expect(isHard(f.session)).toBe(false)
    expect(f.session.km).toBe(7.5)
    expect(fitToday(easy, { body: 'heavy' }).session.km).toBe(9)
  })
  it('Schmerzen und Krankheit: Ruhetag und Hinweis auf Pause, auch mit anderen Angaben', () => {
    for (const body of ['pain', 'sick'] as Body[]) expect(fitToday(tempo, { body, minutes: 30, tempC: 30 })).toMatchObject({ advice: 'pause', session: { type: 'rest' } })
  })
})

describe('Hitze', () => {
  it('folgt der Regel der Recherche', () => {
    expect(heatSlowdownS(255, 10)).toBe(0)
    expect(heatSlowdownS(255, 20)).toBe(5)
    expect(heatSlowdownS(255, 25)).toBe(10)
    expect(heatSlowdownS(255, 30)).toBe(18)
  })
  it('macht den Block langsamer, Pace und Text bleiben gleich', () => {
    const f = fitToday(tempo, { tempC: 25 })
    expect(f.session.pace).toBe('4:25')
    expect(f.session.notes).toContain('@ 4:25')
    expect(f.session.km).toBe(17)
  })
  it('ab 30 °C kein Tempo; ein Test wird verschoben, nicht langsamer gelaufen', () => {
    expect(fitToday(tempo, { tempC: 30 }).session.type).toBe('easy')
    expect(fitToday({ ...tempo, test: 'Generalprobe' }, { tempC: 25 })).toMatchObject({ changed: false, advice: 'move' })
  })
})

describe('Regeln, die immer gelten', () => {
  const sessions = [...allSessions(), tempo, vo2, easy, long]
  it('nie mehr km, nie schneller, nie über der Zeit, immer speicherbar, im Plan unverändert', () => {
    fc.assert(fc.property(
      fc.constantFrom(...sessions), fc.option(fc.integer({ min: 20, max: 200 })), fc.constantFrom<Body>('ok', 'heavy', 'pain', 'sick'), fc.option(fc.integer({ min: -5, max: 38 })),
      (s, minutes, body, tempC) => {
        const f = fitToday(s, { minutes, body, tempC })
        expect(f.session.km ?? 0).toBeLessThanOrEqual(s.km ?? 0)
        if (f.session.pace && s.pace) expect(paceToS(f.session.pace)).toBeGreaterThanOrEqual(paceToS(s.pace))
        if (minutes != null && s.type !== 'race' && !s.anchor && f.advice !== 'move' && f.minutes != null) expect(f.minutes).toBeLessThanOrEqual(minutes)
        if (!f.changed) { expect(f.session).toBe(s); return }
        const saved = SavedOverrides.parse(applyFit({}, s.date, f))
        const shown = effectiveSessions(saved).find((x) => x.date === s.date)!
        expect(shown).toMatchObject({ type: f.session.type, title: f.session.title })
        expect(shown.notes).toBe(f.session.notes)                 // the km and the text agree: nothing is refitted
        const st = sessionStructure(shown)
        if (st) expect(totalKm(st)).toBeCloseTo(shown.km!, 1)
        expect(sessionSeconds(shown)).toBeLessThanOrEqual(sessionSeconds(s) * 1.1)
      }), { numRuns: 3000 })
  })
})

it('qualityKm zählt auch halbe Kilometer in Wiederholungen', () => {
  expect(qualityKm({ ...tempo, notes: '3 ein → 3 × 2,5 km @ 4:15 (1 km Trab) → 3 aus.' })).toBe(7.5)
  expect(qualityKm(tempo)).toBe(10)
})
