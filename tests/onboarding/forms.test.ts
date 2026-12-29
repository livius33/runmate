// What people type into the onboarding must be understood or named, never dropped. Found by the simulation (2026-12-28):
// "44 km" was saved as nothing, and "74:00" for 10 km was read as 74 hours.
import { describe, expect, it } from 'vitest'
import { goalTimeS, kmOverrides, profileInput, type ProfileForm } from '@/lib/onboarding/forms'

const form = (more: Partial<ProfileForm> = {}): ProfileForm => ({
  hrMax: '', hrMaxUnknown: true, age: '34', hrRest: '', hrRestUnknown: true, raceDistance: '', raceTime: '', keepRace: false,
  weight: '', timezone: 'Europe/Berlin', weeklyKm: '', longest: '', experience: '', runDays: [2, 4, 7], longRunDay: 7, ...more,
})

describe('Eingaben der Einrichtung', () => {
  it('liest Zahlen mit Einheit, Komma und Leerzeichen', () => {
    const r = profileInput(form({ weeklyKm: '44 km', longest: '12,5km', weight: ' 71.5 kg ', age: '34 Jahre' }))
    expect(r).toMatchObject({ ok: true, value: { weeklyKm: 44, longestRunKm: 12.5, weightKg: 71.5, age: 34 } })
    expect(kmOverrides('30 km', '')).toEqual({ ok: true, value: { currentKm: 30 } })
  })

  it('nennt das Feld und ein Beispiel, wenn etwas keine Zahl ist', () => {
    const r = profileInput(form({ age: 'dreißig' }))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/Alter.*dreißig.*34/)
    expect(kmOverrides('viel', '').ok).toBe(false)
  })

  it('liest die Zielzeit passend zur Distanz', () => {
    expect(goalTimeS('52:30', '10k')).toEqual({ ok: true, value: 3150 })
    expect(goalTimeS('74:00', '10k')).toEqual({ ok: true, value: 4440 })
    expect(goalTimeS('1:55', 'half')).toEqual({ ok: true, value: 6900 })
    expect(goalTimeS('4:10', 'marathon')).toEqual({ ok: true, value: 15000 })
    expect(goalTimeS('', 'marathon')).toEqual({ ok: true, value: null })
    expect(goalTimeS('0:10', 'half').ok).toBe(false)
  })
})
