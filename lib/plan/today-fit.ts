// "Heute anpassen": fits today's session to the runner's day — time available, how the body feels, temperature.
// The runner asks, sees the result first and then applies it as a manual edit; the engine never calls this.
// Rules and numbers: methodologies/research/today-fit.md. Pure.
import { easyHrCap } from '@/lib/analytics/hr'
import { blockPaces } from './blocks'
import { isHard, type Overrides } from './effective'
import { fmtKm, fmtPace, paceToS } from './format'
import { blockKm, fitSession, formatNotes, sessionStructure, totalKm, type Structure } from './structure'
import type { PlanSession } from './types'

export type Body = 'ok' | 'heavy' | 'pain' | 'sick'
export interface TodayCheck { minutes?: number | null; body?: Body; tempC?: number | null }

export interface TodayFit {
  session: PlanSession          // what today becomes (the same object when nothing changes)
  changed: boolean
  minutes: number | null        // estimated duration of `session`
  why: string[]                 // German, one sentence per rule that applied
  advice?: 'move' | 'pause'     // better than the adapted run: another day, or Krank/Pause
}

export const FIT = {
  hardShare: 0.7, easyShare: 0.75, longShare: 0.8,
  warmMinKm: 1.5, coolMinKm: 1, longWarmMinKm: 3,
  blockMinKm: 2, repsMin: 3, easyMinKm: 3,
  moveBelow: 0.7,
  heatFromC: 15, hotFromC: 25, stopPaceC: 30, perDegree: 0.004, perHotDegree: 0.006,
}

const half = (n: number) => Math.floor(n * 2 + 1e-9) / 2
const r1 = (n: number) => Math.round(n * 10) / 10
const easyS = (date: string) => paceToS(blockPaces(date).easy)

export function structureSeconds(st: Structure, easyPaceS: number): number {
  const quality = st.reps * st.repKm
  return quality * paceToS(st.pace) + (totalKm(st) - quality) * easyPaceS
}

// Estimated duration of any run session, in seconds. Unlike format.ts estimateDurationS it reads half-km repetitions.
export function sessionSeconds(s: PlanSession): number {
  const st = sessionStructure(s)
  if (st && Math.abs(totalKm(st) - (s.km ?? 0)) < 0.05) return structureSeconds(st, easyS(s.date))
  return (s.km ?? 0) * easyS(s.date)
}

// Seconds per km slower at `tempC` than in cool weather.
export function heatSlowdownS(paceS: number, tempC: number): number {
  const mild = Math.max(0, Math.min(tempC, FIT.hotFromC) - FIT.heatFromC)
  const hot = Math.max(0, tempC - FIT.hotFromC)
  return Math.round(paceS * (mild * FIT.perDegree + hot * FIT.perHotDegree))
}

// The structure that fits into `maxS`: warm-up and cool-down shrink first, then repetitions, then their length.
// Null when no block worth running is left.
export function fitStructure(st: Structure, maxS: number, easyPaceS: number, isLong: boolean): Structure | null {
  const warmMin = Math.min(st.warmKm, isLong ? FIT.longWarmMinKm : FIT.warmMinKm)
  const coolMin = Math.min(st.coolKm, FIT.coolMinKm)
  const worth = (x: Structure) => x.reps * x.repKm >= Math.min(FIT.blockMinKm, st.reps * st.repKm) || (st.repKm < 1 && x.reps >= FIT.repsMin)
  const fill = (x: Structure): Structure | null => {
    const left = maxS - structureSeconds({ ...x, warmKm: 0, coolKm: 0 }, easyPaceS)
    const easyKm = half(left / easyPaceS)
    if (easyKm < warmMin + coolMin) return null
    const spare = Math.min(easyKm, st.warmKm + st.coolKm) - warmMin - coolMin
    const room = st.warmKm - warmMin + (st.coolKm - coolMin)
    const warm = room > 0 ? half(warmMin + (spare * (st.warmKm - warmMin)) / room) : warmMin
    return { ...x, warmKm: warm, coolKm: r1(warmMin + coolMin + spare - warm) }
  }
  for (let reps = st.reps; reps >= 1; reps--) {
    const x = { ...st, reps }
    if (!worth(x)) break
    const f = fill(x)
    if (f) return f
  }
  // One repetition is still too long (or the block is continuous): shorten it in half-km steps.
  for (let repKm = half(st.repKm - 0.5); repKm >= 0.5; repKm -= 0.5) {
    const x = { ...st, reps: 1, repKm }
    if (!worth(x)) break
    const f = fill(x)
    if (f) return f
  }
  return null
}

const easyRun = (s: PlanSession, km: number, why: string): PlanSession => {   // `s` = the day as planned
  const { was: _w, pace: _p, test: _t, ...rest } = s
  const { was: _w2, ...orig } = s
  // A pace session keeps its original in `was`, so "wieder mit Tempo" brings it back (effective.ts z2State).
  return {
    ...rest, type: 'easy', km, key: false, title: 'Locker (Z2)',
    notes: `Zone 2, Puls ≤ ${easyHrCap()}, statt ${s.title}. ${why}.`, was: orig,
  }
}

export function fitToday(planned: PlanSession, check: TodayCheck): TodayFit {
  const s = fitSession(planned)          // a plan file's text can name more km than the day has
  const same = (why: string[], advice?: TodayFit['advice']): TodayFit =>
    ({ session: planned, changed: false, minutes: s.type === 'rest' ? null : Math.round(sessionSeconds(s) / 60), why, ...(advice ? { advice } : {}) })
  if (s.type === 'rest' || s.type === 'race' || s.paused || !(s.km ?? 0)) return same([])

  if (check.body === 'sick' || check.body === 'pain') {
    const { pace: _p, km: _k, key: _y, test: _t, was: _w, strength: _s, ...rest } = s
    if (s.anchor) return same([check.body === 'sick' ? 'Krank gehst du nicht an den Start. Sag das Rennen ab.' : 'Mit Schmerzen kein Rennen. Lass sie erst abklären.'], 'pause')
    return {
      session: { ...rest, type: 'rest', title: 'Ruhetag', notes: check.body === 'sick' ? 'Krank: heute kein Lauf.' : 'Schmerzen: heute kein Lauf.' },
      changed: true, minutes: null, advice: 'pause',
      why: [check.body === 'sick'
        ? 'Krank wird nicht gelaufen. Markiere die Tage als Krank, dann baut der Plan den Wiedereinstieg.'
        : 'Schmerzen sind ein Stoppzeichen. Die Kilometer werden nicht nachgeholt. Halten sie an, trag eine Pause ein und lass sie abklären.'],
    }
  }
  if (s.anchor) return same(['Das ist ein Rennen mit festem Termin, es wird nicht angepasst.'])

  const why: string[] = []
  let next = s
  let advice: TodayFit['advice']
  const planKm = s.km!

  if (check.body === 'heavy') {
    if (isHard(s)) {
      next = easyRun(s, Math.max(FIT.easyMinKm, half(planKm * (s.type === 'long' ? FIT.longShare : FIT.hardShare))), 'Schwere Beine')
      if (s.test) { advice = 'move'; why.push(`Der Test „${s.test}“ zählt nur auf erholten Beinen. Verschieb ihn, wenn du kannst.`) }
      why.push(`Schwere Beine: ${fmtKm(next.km!)} km locker statt ${s.title}. Tempo bringt heute wenig und kostet viel.`)
    } else {
      const km = Math.min(planKm, Math.max(FIT.easyMinKm, half(planKm * (s.type === 'long' ? FIT.longShare : FIT.easyShare))))
      next = { ...s, km }
      if (km < planKm) why.push(`Schwere Beine: ${fmtKm(km)} statt ${fmtKm(planKm)} km, so locker wie möglich.`)
    }
  }

  // Heat before time: a slower block takes longer.
  if (check.tempC != null && check.tempC > FIT.heatFromC) {
    const st = sessionStructure(next)
    if (!next.pace || !st) {
      if (check.tempC >= FIT.hotFromC) why.push(`${check.tempC} °C: nach Puls laufen (≤ ${easyHrCap()}), die Pace darf langsamer sein. Früh oder spät starten, trinken.`)
    } else if (next.test) {
      if (heatSlowdownS(paceToS(next.pace), check.tempC) > 0) {
        advice = 'move'
        why.push(`${check.tempC} °C verfälschen den Test „${next.test}“, und er entscheidet über dein Rennziel. Lauf ihn früh am Morgen oder an einem kühleren Tag.`)
      }
    } else if (check.tempC >= FIT.stopPaceC) {
      next = easyRun(s, Math.max(FIT.easyMinKm, half(next.km! * FIT.hardShare)), `${check.tempC} °C`)
      why.push(`Ab ${FIT.stopPaceC} °C kein Tempo: ${fmtKm(next.km!)} km locker nach Puls, am besten früh oder spät.`)
    } else {
      const slow = heatSlowdownS(paceToS(next.pace), check.tempC)
      if (slow > 0) {
        const pace = fmtPace(paceToS(next.pace) + slow)
        why.push(`${check.tempC} °C: Block in ${pace} statt ${next.pace}/km. Das ist dieselbe Belastung wie bei kühlem Wetter.`)
        next = { ...next, pace, notes: formatNotes({ ...st, pace }) }
      }
    }
  }

  if (check.minutes != null && sessionSeconds(next) > check.minutes * 60) {
    const maxS = check.minutes * 60, easy = easyS(s.date)
    const st = sessionStructure(next)
    if (next.test) {
      return { ...same([...why, `Der Test „${next.test}“ braucht seine volle Länge. Verschieb ihn lieber auf einen Tag mit mehr Zeit.`], 'move') }
    }
    const fitted = st ? fitStructure(st, maxS, easy, next.type === 'long') : null
    if (st && fitted) {
      next = { ...next, km: r1(totalKm(fitted)), notes: formatNotes(fitted) }
      const was = st.reps * st.repKm, now = fitted.reps * fitted.repKm
      why.push(now === was
        ? `${check.minutes} Minuten: der ganze Block bleibt, nur Ein- und Auslaufen werden kürzer.`
        : `${check.minutes} Minuten: ${fmtKm(now)} von ${fmtKm(was)} km im Block bleiben. Das Tempo hält die Form, nicht die Kilometer.`)
    } else {
      const km = Math.max(1, half(maxS / easy))
      next = st ? easyRun(s, km, `Nur ${check.minutes} Minuten`) : { ...next, km }
      why.push(st ? `${check.minutes} Minuten reichen nicht für einen sinnvollen Block: ${fmtKm(km)} km locker.` : `${check.minutes} Minuten: ${fmtKm(km)} statt ${fmtKm(planKm)} km.`)
    }
    if (s.type === 'long' && (next.km ?? 0) < planKm * FIT.moveBelow) {
      advice = 'move'
      why.push('Beim langen Lauf zählt die Dauer. An einem Tag mit mehr Zeit bringt er dir mehr.')
    }
  }

  const changed = next !== s && (next.km !== s.km || next.pace !== s.pace || next.type !== s.type || next.notes !== s.notes)
  if (!changed && !why.length) why.push('Passt so, wie es im Plan steht.')
  return { session: changed ? next : planned, changed, minutes: Math.round(sessionSeconds(changed ? next : s) / 60), why, ...(advice ? { advice } : {}) }
}

// The preview saved as a manual edit of the day.
export const applyFit = (overrides: Overrides, date: string, fit: TodayFit): Overrides =>
  fit.changed ? { ...overrides, [date]: { ...fit.session, date } } : overrides

// What the block looks like in one line, for the preview ("2 + 5 + 1 km").
export const blockLine = (s: PlanSession) => {
  const st = sessionStructure(s)
  return st ? `${fmtKm(st.warmKm)} km ein, ${st.reps > 1 ? `${st.reps} × ` : ''}${fmtKm(st.repKm)} km @ ${st.pace}, ${fmtKm(st.coolKm)} km aus (${fmtKm(blockKm(st))} km Block)` : null
}
