import { describe, expect, it } from 'vitest'
import { EMPTY_STATE, credibleMax, nextState, observeHrMax, suggestHrMax, windowStart, type ObservedRun } from '@/lib/analytics/hrmax-observed'
import { describeHrMax, estimateHrMax, resolveProfile, validateProfile } from '@/lib/profile'

const TODAY = '2026-12-03'
const run = (date: string, maxHr: number | null, avgHr: number | null = 150, durationS = 3000): ObservedRun => ({ date, maxHr, avgHr, durationS })

describe('artefact filters', () => {
  it('drops implausible maxima', () => {
    expect(credibleMax(run('2026-10-01', 221))).toBeNull()
    expect(credibleMax(run('2026-10-01', 99, 90))).toBeNull()
    expect(credibleMax(run('2026-10-01', 211, 150))).toBeNull()          // > avg + 60
    expect(credibleMax(run('2026-10-01', 210, 150))).toBe(210)
    expect(credibleMax(run('2026-10-01', 180, 150, 599))).toBeNull()     // < 10 min
    expect(credibleMax(run('2026-10-01', null))).toBeNull()
    expect(credibleMax(run('2026-10-01', 180, null))).toBeNull()
  })
  it('ignores runs older than 24 months', () => {
    expect(windowStart(TODAY)).toBe('2024-12-03')
    expect(observeHrMax([run('2024-12-02', 190), run('2024-12-01', 191), run('2026-01-01', 170)], TODAY)).toBeNull()
  })
})

describe('observation', () => {
  it('needs at least 2 qualified runs on 2 different days', () => {
    expect(observeHrMax([], TODAY)).toBeNull()
    expect(observeHrMax([run('2026-10-01', 190)], TODAY)).toBeNull()
    expect(observeHrMax([run('2026-10-01', 190), run('2026-10-01', 188)], TODAY)).toBeNull()
    expect(observeHrMax([run('2026-10-01', 190), run('2026-10-02', null)], TODAY)).toBeNull()
  })
  it('takes the second-highest day: a single spike does not lift the value', () => {
    const runs = [run('2026-10-01', 205, 160), run('2026-10-05', 184), run('2026-10-09', 181), run('2026-10-12', 178)]
    expect(observeHrMax(runs, TODAY)).toEqual({ value: 184, date: '2026-10-05', runs: 4 })
  })
  it('one day counts once, however many runs it has', () => {
    const runs = [run('2026-10-01', 190), run('2026-10-01', 192), run('2026-10-05', 188), run('2026-10-09', 170)]
    expect(observeHrMax(runs, TODAY)).toEqual({ value: 188, date: '2026-10-05', runs: 4 })
  })
  it('an artefact never counts, even as the top', () => {
    const runs = [run('2026-10-01', 230), run('2026-10-05', 186), run('2026-10-09', 180)]
    expect(observeHrMax(runs, TODAY)).toEqual({ value: 180, date: '2026-10-09', runs: 2 })
  })
})

describe('effective value: own > max(age, runs) > default', () => {
  const obs = { value: 190, date: '2026-10-05', runs: 8 }
  it('own wins and is never replaced', () => {
    const p = resolveProfile({ hrMax: 185 }, 40, obs)
    expect([p.hrMax, p.hrMaxSource]).toEqual([185, 'own'])
    expect(p.hrMaxObservation).toEqual(obs)
  })
  it('runs beat a lower age estimate, the age beats lower runs', () => {
    const high = resolveProfile(null, 40, obs)
    expect([high.hrMax, high.hrMaxSource]).toEqual([190, 'runs'])
    const low = resolveProfile(null, 40, { ...obs, value: estimateHrMax(40) - 3 })
    expect([low.hrMax, low.hrMaxSource]).toEqual([estimateHrMax(40), 'age'])
    expect(resolveProfile(null, 40, { ...obs, value: estimateHrMax(40) }).hrMaxSource).toBe('age')
  })
  it('runs alone beat the example default; nothing at all stays the default', () => {
    expect(resolveProfile(null, null, { ...obs, value: 176 }).hrMaxSource).toBe('runs')
    expect(resolveProfile(null, null, null).hrMaxSource).toBe('default')
  })
  it('caches per observation', () => {
    const s = {}
    expect(resolveProfile(s, 40, obs)).toBe(resolveProfile(s, 40, { ...obs }))
    expect(resolveProfile(s, 40, obs)).not.toBe(resolveProfile(s, 40, null))
  })
  it('validation uses the same fallback', () => {
    expect(validateProfile({ hrRest: 150 }, null, { ...obs, value: 176 }).ok).toBe(false)
    expect(validateProfile({ hrRest: 100 }, null, { ...obs, value: 176 }).ok).toBe(true)
  })
  it('the source is always named', () => {
    expect(describeHrMax(resolveProfile({ hrMax: 185 }, 40, obs)).source).toBe('eigener Wert')
    expect(describeHrMax(resolveProfile(null, 40, obs)).source).toBe('aus deinen Läufen (höchster glaubwürdiger Wert der letzten 24 Monate, Lauf vom 05.10.2026)')
    expect(describeHrMax(resolveProfile(null, 40)).source).toContain('±10')
    expect(describeHrMax(resolveProfile(null)).source).toBe('Beispielwert 190 – bitte eintragen')
    for (const p of [resolveProfile(null, 40, obs), resolveProfile(null, 40), resolveProfile(null)]) expect(describeHrMax(p).note).toContain('harter Test')
  })
})

describe('suggestion for an own value', () => {
  const obs = { value: 192, date: '2026-10-05', runs: 6 }
  it('only from own + 5', () => {
    expect(suggestHrMax(187, obs)).toEqual(obs)
    expect(suggestHrMax(188, obs)).toBeNull()
    expect(suggestHrMax(null, obs)).toBeNull()
    expect(suggestHrMax(180, null)).toBeNull()
  })
  it('a declined suggestion returns only for a higher value', () => {
    expect(suggestHrMax(185, obs, 192)).toBeNull()
    expect(suggestHrMax(185, { ...obs, value: 194 }, 192)).not.toBeNull()
  })
})

describe('notice on change', () => {
  const at = TODAY
  it('first observation above the estimate: note from the estimate', () => {
    expect(nextState(null, { value: 192, source: 'runs' }, 183, at).notice).toEqual({ from: 183, to: 192, at })
  })
  it('no note without runs involved, none for an own value, none when unchanged', () => {
    expect(nextState(null, { value: 183, source: 'age' }, 183, at).notice).toBeNull()
    expect(nextState({ ...EMPTY_STATE, notice: { from: 1, to: 2, at } }, { value: 190, source: 'own' }, 183, at).notice).toBeNull()
    const prev = nextState(null, { value: 192, source: 'runs' }, 183, at)
    expect(nextState({ ...prev, notice: null }, { value: 192, source: 'runs' }, 183, at).notice).toBeNull()
  })
  it('after the note was read, the next change starts from the last reported value', () => {
    const read = { ...nextState(null, { value: 192, source: 'runs' }, 183, at), notice: null }
    expect(nextState(read, { value: 194, source: 'runs' }, 183, '2026-12-10').notice).toEqual({ from: 192, to: 194, at: '2026-12-10' })
    expect(nextState(read, { value: 183, source: 'age' }, 183, '2026-12-10').notice).toEqual({ from: 192, to: 183, at: '2026-12-10' })
  })
  it('an unread note keeps its "from" over consecutive changes (180 → 185 → 192 reads 180 → 192)', () => {
    const first = nextState(null, { value: 185, source: 'runs' }, 180, '2026-12-05')
    expect(first.notice).toEqual({ from: 180, to: 185, at: '2026-12-05' })
    expect(nextState(first, { value: 192, source: 'runs' }, 180, '2026-12-10').notice).toEqual({ from: 180, to: 192, at: '2026-12-10' })
  })
  it('back at the value the unread note started from: no note', () => {
    const first = nextState(null, { value: 185, source: 'runs' }, 180, '2026-12-05')
    expect(nextState(first, { value: 180, source: 'age' }, 180, '2026-12-10').notice).toBeNull()
  })
})
