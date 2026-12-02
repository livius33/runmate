import { describe, expect, it } from 'vitest'
import { DEFAULT_PROFILE, estimateHrMax, resolveProfile } from '@/lib/profile'
import { buildProfiles, type ProfileInput } from '@/lib/onboarding/profile'

describe('HFmax estimate from age (Tanaka 208 − 0.7 × age)', () => {
  it('matches the research values for 30 / 50 / 70', () => {
    expect(Math.abs(estimateHrMax(30) - 187)).toBeLessThanOrEqual(1)
    expect(Math.abs(estimateHrMax(50) - 173)).toBeLessThanOrEqual(1)
    expect(Math.abs(estimateHrMax(70) - 159)).toBeLessThanOrEqual(1)
  })

  it('without an own HFmax the age gives the estimate and marks it', () => {
    const p = resolveProfile({ hrRest: 55 }, 50)
    expect(p.hrMax).toBe(estimateHrMax(50))
    expect(p.hrMaxSource).toBe('age')
    expect(p.pbHr).toBe(Math.round(estimateHrMax(50) * 0.84))
  })

  it('without age (or with an implausible one) the example default stays', () => {
    for (const age of [null, undefined, 5, 120, NaN]) {
      const p = resolveProfile({ hrRest: 55 }, age as number | null)
      expect(p.hrMax).toBe(DEFAULT_PROFILE.hrMax)
      expect(p.hrMaxSource).toBe('default')
    }
    expect(resolveProfile(null).hrMaxSource).toBe('default')
  })

  it('an own HFmax wins over the age, even a stored 190', () => {
    const own190 = resolveProfile({ hrMax: 190 }, 70)
    expect([own190.hrMax, own190.hrMaxSource]).toEqual([190, 'own'])
    expect(resolveProfile({ hrMax: 201 }, 30).hrMax).toBe(201)
  })

  it('caches per profile object and age', () => {
    const stored = { hrMax: null }
    expect(resolveProfile(stored, 30)).toBe(resolveProfile(stored, 30))
    expect(resolveProfile(stored, 30).hrMax).not.toBe(resolveProfile(stored, 70).hrMax)
  })

  it('onboarding stores no estimate: HFmax stays empty and follows the age', () => {
    const input: ProfileInput = {
      hrMax: null, hrMaxUnknown: true, age: 50, hrRest: null, race: null, weightKg: null, timezone: 'Europe/Berlin',
      weeklyKm: 30, experience: null, runDays: [2, 4, 6, 7], longRunDay: 7,
    }
    const r = buildProfiles(input)
    expect(r.ok && r.user.hrMax).toBeNull()
    expect(r.ok && r.athlete.age).toBe(50)
    expect(r.ok && r.notes.join(' ')).toContain('±10')
    const own = buildProfiles({ ...input, hrMax: 185, hrMaxUnknown: false })
    expect(own.ok && own.user.hrMax).toBe(185)
  })
})
