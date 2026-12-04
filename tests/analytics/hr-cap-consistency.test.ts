// One HR cap everywhere: when an own/Garmin limit is outside its plausibility window the engine falls back to the
// default share (0.80 / 0.92 of HFmax) and the plan, insight and check texts must name that same limit.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { blockHrCap, capFallbacks, easyHrCap, hrZones, thresholdHrCap } from '@/lib/analytics/hr'
import { checkPace } from '@/lib/plan/pace-check'
import { sessionTargets } from '@/lib/insights/today'
import { currentScope, setProcessScope } from '@/lib/scope'
import type { PlanSession } from '@/lib/plan/types'

const prev = currentScope()
afterEach(() => { setProcessScope(prev.userId, prev.profile, prev.live) })
const own = (floors: [number, number, number, number]) => ({ hrMax: 190, zones: { floors, source: 'own' as const, at: 1 } })
const session = (extra: Partial<PlanSession> = {}) => ({ date: '2026-03-03', type: 'easy', km: 8, title: 'Locker', ...extra }) as PlanSession

describe('Fallback der Plan-Obergrenzen', () => {
  // Z3 floor 118 = 0.62·HFmax (below the 0.72 window), Z5 floor 188 = 0.99·HFmax (above 0.97).
  const bad = () => own([100, 118, 150, 188])

  it('easyHrCap/thresholdHrCap liefern 0,80 / 0,92 · HFmax', () => {
    setProcessScope('u', bad())
    expect(capFallbacks()).toEqual({ easy: true, threshold: true })
    expect(easyHrCap()).toBe(Math.round(0.8 * 190))
    expect(thresholdHrCap()).toBe(Math.round(0.92 * 190))
    expect(hrZones()[1].max).toBe(118)                         // the displayed zones stay as entered
  })

  it('checkPace (lockerer Lauf) und blockHrCap nutzen dieselbe Grenze', () => {
    setProcessScope('u', bad())
    expect(checkPace(session(), null).hr?.cap).toBe(152)
    expect(blockHrCap(280, { distanceKm: 42.195, goalPaceS: 300 })).toBe(175)
  })

  it('Plantexte nennen die Grenze der Engine, nicht die rohe Zonengrenze', () => {
    setProcessScope('u', bad())
    expect(sessionTargets(session())[0]).toBe(`HF ${hrZones()[1].min}–152`)
    expect(sessionTargets(session({ pace: '3:30' }))[1]).toBe(`HF ${hrZones()[3].min}–175`)
  })

  it('plausible eigene Grenzen gelten unverändert', () => {
    setProcessScope('u', own([100, 140, 158, 172]))
    expect(capFallbacks()).toEqual({ easy: false, threshold: false })
    expect(easyHrCap()).toBe(140)
    expect(thresholdHrCap()).toBe(172)
    expect(checkPace(session(), null).hr?.cap).toBe(140)
  })

  it('Garmins Z2-Obergrenze 0,70 · HFmax (Werkszone) fällt zurück, 0,72 gilt', () => {
    setProcessScope('u', own([95, 133, 152, 171]))            // 133 = 0.70
    expect(capFallbacks().easy).toBe(true)
    setProcessScope('u', own([95, 137, 152, 171]))            // 137 = 0.721
    expect(capFallbacks().easy).toBe(false)
  })
})

describe('Kein Text nutzt die rohe Z2/Z4-Obergrenze als Grenze', () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : []
  })
  it('lib/plan und lib/insights lesen hrZones()[1|3].max / Z2().max nicht', () => {
    const offenders = [...walk('lib/plan'), ...walk('lib/insights')]
      .filter((f) => !f.endsWith('structure.ts'))   // structure.ts: the Zone-2 glossary describes the zone itself
      .filter((f) => /hrZones\(\)\[[13]\]\.max|\bZ[24]\(\)\.max/.test(readFileSync(f, 'utf8')))
    expect(offenders).toEqual([])
  })
})
