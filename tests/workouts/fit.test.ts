// Workouts for the watch: the steps match the plan, and the FIT file reads back as the same workout.
import { describe, expect, it } from 'vitest'
import FitParser from 'fit-file-parser'
import { crc16, encodeWorkout, workoutFileName } from '@/lib/workouts/fit'
import { flatSteps, workoutOf } from '@/lib/workouts/steps'
import { easyHrCap } from '@/lib/analytics/hr'
import { allSessions } from '@/lib/plan/blocks'
import { fitSession, sessionStructure, stridesCount } from '@/lib/plan/structure'
import type { PlanSession } from '@/lib/plan/types'

const D = '2026-10-06'
const tempo: PlanSession = { date: D, type: 'tempo', km: 17, title: 'Schwellenläufe', pace: '4:15', notes: '3 ein → 2 × 5 km @ 4:15 (1 km Trab) → 3 aus.' }
const parse = async (b: Uint8Array) => (await new FitParser({ mode: 'list', force: false, lengthUnit: 'm', speedUnit: 'm/s' }).parseAsync(Buffer.from(b))) as Record<string, any>
const km = (s: PlanSession) => flatSteps(workoutOf(s)!).reduce((t, x) => t + (x.meters ?? 0), 0) / 1000

describe('Schritte', () => {
  it('Intervalle: Pausen nur zwischen den Wiederholungen', () => {
    const w = workoutOf(tempo)!
    expect(flatSteps(w).map((s) => [s.intensity, s.meters])).toEqual([
      ['warmup', 3000], ['interval', 5000], ['recovery', 1000], ['interval', 5000], ['cooldown', 3000]])
    expect(flatSteps(w)[1].target).toEqual({ kind: 'pace', fastS: 250, slowS: 260 })
  })
  it('Steigerungen und Bergläufe werden Wiederholungen nach Zeit', () => {
    const strides = workoutOf({ date: D, type: 'easy', km: 10, title: 'Locker', notes: 'Locker, Puls ≤ 142. Dazu 4 × 20 s Steigerungen.' })!
    expect(strides.steps[1]).toMatchObject({ kind: 'repeat', times: 4, steps: [{ seconds: 20 }, { intensity: 'recovery' }] })
    const hills = workoutOf({ date: D, type: 'tempo', km: 12, title: 'Bergläufe', notes: '12 km locker, darin 8 × 45 s zügig bergauf, locker zurück.' })!
    expect(hills.steps.map((x) => x.kind)).toEqual(['step', 'repeat', 'step'])
  })
  it('Ruhetag und Pause haben kein Workout', () => {
    expect(workoutOf({ date: D, type: 'rest', title: 'Ruhetag' })).toBeNull()
    expect(workoutOf({ ...tempo, paused: 'krank' })).toBeNull()
  })
  it('jeder strukturierte Tag und das Rennen: Summe der Schritte = Plan-km', () => {
    for (const s of allSessions()) {
      const f = fitSession(s)
      if (s.type === 'race' || sessionStructure(f)) expect(km(s), `${s.date} ${f.notes}`).toBeCloseTo(f.km!, 1)
    }
  })
})

it('erkennt Steigerungen in beiden Schreibweisen', () => {
  expect(stridesCount('Mit 6 Steigerungen am Ende')).toBe(6)
  expect(stridesCount('Locker mit 4 × 20 s Steigerungen.')).toBe(4)
})

describe('FIT-Datei', () => {
  it('liest sich als dasselbe Workout zurück', async () => {
    const w = workoutOf({ ...tempo, km: 19, notes: '3 ein → 3 × 4 km @ 4:15 (1 km Trab) → 2 aus.' })!
    const f = await parse(encodeWorkout(w))
    const { workout, workout_step: steps } = f.messages as Record<string, Record<string, any>[]>
    expect(workout[0]).toMatchObject({ sport: 'running', num_valid_steps: 6, wkt_name: 'Schwellenläufe 19 km' })
    expect(steps.map((x) => [x.wkt_step_name ?? null, x.duration_type, x.duration_value])).toEqual([
      ['Einlaufen', 'distance', 300000], ['Block @ 4:15', 'distance', 400000], ['Trab', 'distance', 100000],
      [null, 'repeat_until_steps_cmplt', 1], ['Block @ 4:15', 'distance', 400000], ['Auslaufen', 'distance', 200000]])
    // 4:20/km to 4:10/km in mm/s; heart rate is bpm + 100
    expect(steps[1]).toMatchObject({ target_type: 'speed', custom_target_value_low: 3846, custom_target_value_high: 4000 })
    expect(steps[0]).toMatchObject({ target_type: 'heart_rate', custom_target_value_high: easyHrCap() + 100 })
  })
  it('Prüfsummen stimmen für jeden Tag des Plans, Namen bleiben in ihrem Feld', () => {
    for (const s of allSessions()) {
      const w = workoutOf({ ...s, title: `${s.title} ${'ü'.repeat(60)}` })
      if (!w) continue
      const b = encodeWorkout(w)
      expect(crc16(b)).toBe(0)                                     // data followed by its own CRC
      expect(crc16(b.slice(0, 14))).toBe(0)
      expect(new DataView(b.buffer).getUint32(4, true)).toBe(b.length - 16)
    }
  })
  it('Dateiname ohne Sonderzeichen', () => expect(workoutFileName(workoutOf(tempo)!)).toBe('2026-10-06-schwellenlaeufe-17-km.fit'))
})
