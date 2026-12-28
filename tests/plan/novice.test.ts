// One novice switch (methodologies/research/experience-levels.md, Decision): isNovice() is the only place that reads the
// experience label; intermediate/advanced/elite must stay identical until new evidence changes this test on purpose.
import { describe, expect, it } from 'vitest'
import { listMethodologies } from '@/lib/plan/methodology/load'
import { buildSkeleton } from '@/lib/plan/generator/skeleton'
import { buildDays } from '@/lib/plan/generator/days'
import { isNovice, NOVICE_BASE_KM } from '@/lib/plan/novice'
import type { AthleteProfile, Experience } from '@/lib/plan/athlete-profile'

const template = listMethodologies().valid.find((m) => m.id === 'daniels-marathon')!.params
const profile = (experience: Experience | null): AthleteProfile => ({
  v: 1, age: 40, weightKg: 70, heightCm: null, experience, weeklyKm: null,
  availableDays: [1, 2, 3, 4, 6, 7], longRunDay: 6, qualityDays: [2, 4], kbDays: [], restDay: 5,
  maxKmWeekday: null, maxKmWeekend: null, fitnessMethod: 'threshold', thresholdPaceS: 300, fiveKS: null, savedAt: null,
})
// Marathon 4:16 (pace 364 s/km), 21 weeks.
function plan(experience: Experience | null, baseKm: number) {
  const sk = buildSkeleton({ template, distance: 'marathon', raceDate: '2027-05-02', start: '2026-12-07', currentKm: baseKm, provenKm: baseKm, experience, age: 40 })
  if (!sk.ok) throw new Error(sk.error)
  const d = buildDays(sk, { template, distance: 'marathon', raceDate: '2027-05-02', racePaceS: 364, profile: profile(experience), longest30Km: Math.round(baseKm / 2) })
  if (!d.ok) throw new Error(d.error)
  return { sk, d }
}
const runsPerWeek = (p: ReturnType<typeof plan>) =>
  p.d.weeks.slice(0, -1).map((w) => p.d.sessions.filter((s) => s.date >= w.start && s.date <= w.end && (s.km ?? 0) > 0 && s.type !== 'rest').length)
const recoveryWeeks = (p: ReturnType<typeof plan>) => p.sk.weeks.filter((w) => w.kind === 'recovery').length

describe('isNovice', () => {
  const others: (Experience | null)[] = ['intermediate', 'advanced', 'elite', null]
  it('Wahrheitstabelle: Label novice ODER Basisumfang < 20 km', () => {
    expect(NOVICE_BASE_KM).toBe(20)
    for (const km of [15, 19.9, 20, 40]) {
      expect(isNovice({ experience: 'novice' }, km)).toBe(true)
      for (const e of others) expect(isNovice({ experience: e }, km)).toBe(km < 20)
    }
  })
  it('kein Profil: nur der Umfang entscheidet', () => {
    expect(isNovice(null, 15)).toBe(true)
    expect(isNovice(undefined, 25)).toBe(false)
  })
})

describe('ein Schalter im Generator', () => {
  it('intermediate bei 15 km == novice bei 15 km (identischer Plan)', () => {
    const a = plan('intermediate', 15)
    const n = plan('novice', 15)
    expect(a.sk.weeks).toEqual(n.sk.weeks)
    expect(a.sk.peakKm).toBe(n.sk.peakKm)
    expect(a.d.sessions).toEqual(n.d.sessions)
    expect(runsPerWeek(a)).toEqual(runsPerWeek(n))
    expect(Math.max(...runsPerWeek(a))).toBeLessThanOrEqual(4)
    // Recovery every 3rd week (vs. every 4th for the template): more recovery weeks than the normal rhythm.
    expect(recoveryWeeks(a)).toBe(recoveryWeeks(n))
    expect(recoveryWeeks(a)).toBeGreaterThan(recoveryWeeks(plan('intermediate', 25)))
  })
  it('intermediate bei 40 km bleibt wie vor der Änderung (Werte aus feature/vdot-paces)', () => {
    const p = plan('intermediate', 40)
    expect(p.sk.peakKm).toBe(54)
    expect(recoveryWeeks(p)).toBe(4)
    expect(Math.max(...runsPerWeek(p))).toBe(5)              // the longer long run (low-volume.md) leaves no km for a sixth
    expect(p.d.weeks.map((w) => w.km).reduce((a, b) => a + b, 0)).toBe(952)
  })
  it('novice bei 40 km bleibt streng (Label wirkt weiter)', () => {
    const p = plan('novice', 40)
    expect(p.sk.peakKm).toBe(50)
    expect(Math.max(...runsPerWeek(p))).toBeLessThanOrEqual(4)
  })
  it('intermediate, advanced, elite (und ohne Angabe) liefern identische Pläne', () => {
    for (const km of [15, 19.9, 25, 40, 70]) {
      const ref = plan('intermediate', km)
      for (const e of ['advanced', 'elite', null] as const) {
        const o = plan(e, km)
        expect(o.sk.weeks).toEqual(ref.sk.weeks)
        expect(o.d.sessions).toEqual(ref.d.sessions)
        expect(o.d.warnings).toEqual(ref.d.warnings)
      }
    }
  })
})
