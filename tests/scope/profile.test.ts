// AC-6 (Phase 2): zones, race caps, athlete facts and "today" derive from the runner's profile; a missing profile
// gives marked example defaults.
import { describe, expect, it } from 'vitest'
import { DEFAULT_PROFILE, LTHR_ZONES_ENABLED, describeHrMax, lthrWarnings, resolveProfile, validateProfile } from '@/lib/profile'
import { hrZones, raceHr, zonesFor } from '@/lib/analytics/hr'
import { athlete } from '@/lib/athlete'
import { createScope } from '@/lib/scope'
import { todayLocal } from '@/lib/dates'

describe('Profil → Zonen', () => {
  it('ohne Profil: die bisherigen Beispielwerte, alle als Standard markiert', () => {
    const p = resolveProfile(null)
    expect(p.hrMax).toBe(190)
    expect(p.hrRest).toBe(60)
    expect(p.timezone).toBe('Europe/Berlin')
    expect(p.defaults).toEqual(expect.arrayContaining(['hrMax', 'hrRest', 'timezone', 'weightKg', 'pbTime']))
    // The default example values of hr.ts (HFmax 190), the shares since hr-zones-default.md: 70/80/87/92 %.
    expect(hrZones(p).map((z) => [z.min, z.max])).toEqual([[0, 133], [133, 152], [152, 165], [165, 175], [175, 999]])
    expect(raceHr(42.195, p)).toEqual({ cap: 165, hard: 170 })
  })

  it('Renn-HF bleibt distanzbasiert (HFmax 190: 87 / 89 / 92,5 %)', () => {
    const p = resolveProfile(null)
    expect(raceHr(42.195, p).cap).toBeCloseTo(165, -1)
    expect(Math.abs(raceHr(42.195, p).cap - 165)).toBeLessThanOrEqual(1)
    expect(Math.abs(raceHr(21.0975, p).cap - 169)).toBeLessThanOrEqual(1)
    expect(Math.abs(raceHr(10, p).cap - 176)).toBeLessThanOrEqual(1)
  })

  it('eigene HFmax verschiebt Zonen, Rennpuls und Athletendaten', () => {
    const p = resolveProfile({ hrMax: 200, hrRest: 65, weightKg: 65.5, pbTime: '3:12' })
    expect(p.defaults).not.toContain('hrMax')
    expect(p.defaults).toContain('vo2max')
    expect(hrZones(p)[1]).toMatchObject({ min: 140, max: 160 })
    expect(raceHr(42.195, p).cap).toBe(174)
    expect(raceHr(21.0975, p).cap).toBe(178)
    expect(athlete(p)).toMatchObject({ hrMax: 200, zone2: [140, 160], raceHrCap: 174, weightKg: 65.5, pb: { time: '3:12', hr: 168 } })
  })

  it('LTHR-Modell: Zonen als Anteile der LTHR (Friel), ohne LTHR zurück auf HFmax', () => {
    expect(zonesFor({ hrMax: 195, hrRest: 60, lthr: 172, zoneModelUsed: 'lthr' }).map((z) => z.max)).toEqual([146, 155, 163, 172, 999])
    const noLt = resolveProfile({ hrMax: 195, zoneModel: 'lthr' })
    expect(noLt.zoneModelUsed).toBe('hrmax')
    expect(zonesFor(noLt)).toEqual(zonesFor(resolveProfile({ hrMax: 195 })))
  })

  it('LTHR-Modell freigeschaltet (hr-model.md §3): gespeichertes "lthr" mit LTHR ergibt Friel-Zonen', () => {
    expect(LTHR_ZONES_ENABLED).toBe(true)
    const lt = resolveProfile({ hrMax: 195, lthr: 172, zoneModel: 'lthr' })
    expect(lt.zoneModelUsed).toBe('lthr')
    expect(lt.zonesSourceUsed).toBe('lthr')
    expect(hrZones(lt).map((z) => z.max)).toEqual([146, 155, 163, 172, 999])
    expect(validateProfile({ hrMax: 195, lthr: 172, zoneModel: 'lthr' })).toMatchObject({ ok: true, profile: { zoneModel: 'lthr', lthr: 172 } })
    expect(validateProfile({ hrMax: 195, zoneModel: 'lthr' })).toMatchObject({ ok: false })
  })

  it('LTHR 170: Grenzen 145 / 153 / 162 / 170 (hr-model.md §7.6)', () => {
    const z = zonesFor({ hrMax: 190, hrRest: 60, lthr: 170, zoneModelUsed: 'lthr' })
    expect(z.map((x) => [x.min, x.max])).toEqual([[0, 145], [145, 153], [153, 162], [162, 170], [170, 999]])
  })

  it('jede LTHR 130–200: Grenzen = Friel-Anteil ± 0,5, L liegt in Z5, L − 1 in Z4 (hr-model.md §7.7)', () => {
    const S = [0.85, 0.90, 0.95, 1.0]
    for (let L = 130; L <= 200; L++) {
      const z = zonesFor({ hrMax: 210, hrRest: 50, lthr: L, zoneModelUsed: 'lthr' })
      for (let i = 0; i < 4; i++) expect(Math.abs(z[i].max - S[i] * L)).toBeLessThanOrEqual(0.5)
      expect(z.findIndex((x) => L >= x.min && L < x.max)).toBe(4)
      expect(z.findIndex((x) => L - 1 >= x.min && L - 1 < x.max)).toBe(3)
    }
  })

  it('Renn-Grenzen bleiben im LTHR-Modell an der HFmax; Beispiel-HFmax bleibt als solche markiert (hr-model.md §3.3.2, §7.8)', () => {
    const lt = resolveProfile({ lthr: 165, zoneModel: 'lthr' })
    expect(lt.zoneModelUsed).toBe('lthr')
    expect(raceHr(42.195, lt)).toEqual(raceHr(42.195, resolveProfile(null)))
    expect(lt.hrMaxSource).toBe('default')
    expect(describeHrMax(lt).source).toContain('Beispielwert')
  })

  it('LTHR/HFmax außerhalb 0,80–0,95 warnt, blockiert aber nicht (hr-model.md §3.3.4)', () => {
    const ok = validateProfile({ hrMax: 190, lthr: 170, zoneModel: 'lthr' })
    expect(ok).toMatchObject({ ok: true, warnings: [] })
    const low = validateProfile({ hrMax: 190, lthr: 140, zoneModel: 'lthr' })
    expect(low).toMatchObject({ ok: true, profile: { lthr: 140 } })
    expect(low.ok && low.warnings[0]).toMatch(/74 %.*80–95 %/)
    const high = validateProfile({ hrMax: 190, lthr: 185 })
    expect(high.ok && high.warnings).toHaveLength(1)
    expect(lthrWarnings(152, 190)).toEqual([])          // exactly 0.80
    expect(lthrWarnings(180, 190)).toEqual([])          // 0.947
    // without an own HFmax the effective one (age estimate) is the reference: age 40 → 180, LTHR 175 = 0.97
    const est = validateProfile({ lthr: 175 }, 40)
    expect(est.ok && est.warnings[0]).toContain('HFmax (180)')
  })

  it('"heute" in der Zeitzone des Profils', () => {
    const at = new Date('2026-11-01T23:30:00Z')
    expect(todayLocal(at, createScope('a', { timezone: 'Europe/Berlin' }).profile.timezone)).toBe('2026-11-02')
    expect(todayLocal(at, createScope('b', { timezone: 'America/New_York' }).profile.timezone)).toBe('2026-11-01')
    expect(resolveProfile({ timezone: 'Mars/Olympus' }).timezone).toBe(DEFAULT_PROFILE.timezone)
  })
})

describe('Profil-Formular', () => {
  it('leere Felder werden null (= Standard), gültige Werte gespeichert', () => {
    const r = validateProfile({ hrMax: '198', hrRest: '', lthr: null, pbTime: '3:05:30', easyPace: '5:15', timezone: 'Europe/Lisbon', zoneModel: '' })
    expect(r).toEqual({ ok: true, warnings: [], profile: expect.objectContaining({ hrMax: 198, hrRest: null, lthr: null, zoneModel: null, pbTime: '3:05:30', easyPace: '5:15', timezone: 'Europe/Lisbon' }) })
  })

  // hr_max, hr_rest, lthr and pb_hr are integer columns: a decimal made Postgres reject the save (500).
  it('Pulswerte werden ganze Zahlen, Gewicht und VO2max behalten eine Nachkommastelle', () => {
    const r = validateProfile({ hrMax: 185.5, hrRest: '50.4', lthr: 160.5, pbHr: 170.2, weightKg: 70.25, vo2max: 55.55 })
    expect(r).toEqual({ ok: true, warnings: [], profile: expect.objectContaining({ hrMax: 186, hrRest: 50, lthr: 161, pbHr: 170, weightKg: 70.3, vo2max: 55.6 }) })
  })

  it.each([
    [{ hrMax: 300 }, 'HFmax'],
    [{ hrMax: 130, hrRest: 100 }, 'Ruhepuls und HFmax'],
    [{ zoneModel: 'lthr' }, 'LTHR'],
    [{ hrMax: 180, lthr: 185 }, 'LTHR muss unter'],
    [{ easyPace: '5:75' }, 'Lockeres Tempo'],
    [{ timezone: 'Nowhere/City' }, 'Zeitzone'],
  ])('lehnt %j ab', (input, msg) => {
    const r = validateProfile(input)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain(msg)
  })
})

describe('validateProfile gegen die wirksame HFmax', () => {
  it('Alter 70 (Schätzung 159): LTHR 170 abgelehnt, ohne Alter (190) erlaubt, eigene HFmax gewinnt', () => {
    expect(validateProfile({ lthr: 170 }, 70)).toMatchObject({ ok: false })
    expect(validateProfile({ lthr: 170 })).toMatchObject({ ok: true })
    expect(validateProfile({ lthr: 170, hrMax: 185 }, 70)).toMatchObject({ ok: true })
    expect(validateProfile({ hrRest: 125 }, 70)).toMatchObject({ ok: false })
  })
})
