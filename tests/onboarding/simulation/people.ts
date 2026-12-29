// Invented runners for the simulation: everything a person can type or pick in the onboarding, sensible and not. Drawn
// from a seed, so runner 417 of seed 1 is always the same one.
import { addDays, format, parseISO } from 'date-fns'
import type { ProfileForm } from '@/lib/onboarding/forms'
import type { RaceDistance } from '@/lib/onboarding/profile'
import type { RaceKind } from '@/lib/onboarding/race-plan'
import type { Weekday } from '@/lib/plan/athlete-profile'

export function random(seed: number) {
  let a = seed >>> 0
  const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const r = {
    next, chance: (p: number) => next() < p, int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: <T,>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)],
    some: <T,>(xs: readonly T[], n: number): T[] => { const p = [...xs], out: T[] = []; while (out.length < n && p.length) out.push(p.splice(Math.floor(next() * p.length), 1)[0]); return out },
  }
  return r
}
export type Random = ReturnType<typeof random>

export interface Run { date: string; km: number; paceS: number; race: boolean }
export interface Person {
  now: Date
  form: ProfileForm
  runs: Run[]                    // imported in the source step; empty = skipped
  wants: 'race' | 'base'
  race: { name: string; date: string; kind: RaceKind; goalTime: string; otherMethod: boolean }
  weekKm: number                 // what they really run
  easyS: number                  // their everyday pace, s/km
  discards: boolean              // takes the first plan back once and plans again
}

const ZONES = ['Europe/Berlin', 'Europe/Vienna', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'Asia/Tokyo', 'Pacific/Auckland', 'Pacific/Honolulu', 'Pacific/Kiritimati', 'Asia/Kolkata', 'UTC']
const KM: Record<RaceDistance, number> = { '5k': 5, '10k': 10, half: 21.0975, marathon: 42.195 }
const two = (n: number) => String(n).padStart(2, '0')
const hms = (s: number) => `${Math.floor(s / 3600)}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`
const mmss = (s: number) => `${Math.floor(s / 60)}:${two(s % 60)}`
const day = (d: string, n: number) => format(addDays(parseISO(d), n), 'yyyy-MM-dd')

// A number the way people type it.
function typed(r: Random, n: number, unit: string): string {
  const s = String(n)
  return r.pick([s, s, s, s.replace('.', ','), s.replace('.', ','), ` ${s} `, `${s.replace('.', ',')} ${unit}`, `${s}${unit}`])
}

export function person(r: Random): Person {
  const now = new Date(Date.UTC(2026, 11, 29) + r.int(0, 500) * 86_400_000 + r.int(0, 86_399) * 1000)
  const today = now.toISOString().slice(0, 10)
  const level = r.next()
  const weekKm = level < 0.06 ? r.pick([0, 1, 2, 3, 300, 299, 250]) : level < 0.36 ? r.int(4, 15) : level < 0.72 ? r.int(16, 40) : level < 0.93 ? r.int(41, 80) : r.int(81, 160)
  const kmText = r.chance(0.15) ? weekKm + 0.5 : weekKm
  const easyS = weekKm > 80 ? r.int(260, 330) : weekKm > 40 ? r.int(290, 390) : r.chance(0.15) ? r.int(540, 720) : r.int(330, 540)
  const raceDistance = r.chance(0.5) ? '' as const : r.pick(['5k', '10k', 'half', 'marathon'] as const)
  const raceS = raceDistance ? Math.round(KM[raceDistance] * easyS * (r.int(76, 95) / 100)) : 0
  const n = r.pick([0, 1, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 7])
  const runDays = r.some([1, 2, 3, 4, 5, 6, 7] as Weekday[], n).sort((a, b) => a - b)
  const unknownHr = r.chance(0.6)
  const form: ProfileForm = {
    hrMax: unknownHr ? '' : r.chance(0.9) ? typed(r, r.int(160, 210), 'bpm') : r.pick(['90', '300', 'keine Ahnung', '1855', '-180']),
    hrMaxUnknown: unknownHr && r.chance(0.8),
    age: r.chance(0.1) ? r.pick(['', '7', '9', '101', '0', '-3', 'dreißig']) : r.chance(0.1) ? r.pick(['10', '100', '99', '12', '85']) : typed(r, r.int(16, 75), 'Jahre'),
    hrRest: r.chance(0.5) ? '' : r.chance(0.92) ? String(r.int(38, 80)) : r.pick(['5', '200', 'x']), hrRestUnknown: r.chance(0.3),
    raceDistance, raceTime: !raceDistance ? '' : r.chance(0.08) ? r.pick(['1', '25', '2 Stunden', '0:00', '99:99', '10:00:00']) : raceS >= 3600 ? r.pick([hms(raceS), hms(raceS), hms(raceS).slice(0, 4)]) : r.pick([mmss(raceS), hms(raceS)]),
    keepRace: false,
    weight: r.chance(0.5) ? '' : r.chance(0.94) ? typed(r, r.int(45, 120), 'kg') : r.pick(['7', '900', 'viel']),
    timezone: r.chance(0.97) ? r.pick(ZONES) : r.pick(['Berlin', '', 'Mond/Krater']),
    weeklyKm: r.chance(0.1) ? '' : r.chance(0.03) ? r.pick(['-5', '1000', 'wenig']) : typed(r, kmText, 'km'),
    longest: r.chance(0.4) ? '' : r.chance(0.06) ? r.pick(['0', '80', '-2', 'lang']) : typed(r, Math.max(1, Math.round(weekKm * r.pick([0.25, 0.35, 0.5, 0.7, 1, 1.2]) * 2) / 2), 'km'),
    experience: r.pick(['', 'novice', 'intermediate', 'advanced', 'elite'] as const),
    runDays, longRunDay: r.chance(0.8) && runDays.length ? r.pick(runDays) : r.pick([1, 2, 3, 4, 5, 6, 7] as Weekday[]),
  }

  const runs: Run[] = []
  if (r.chance(0.3) && weekKm > 0) {
    const weeks = r.pick([1, 2, 3, 6, 12, 30, 60]), pause = r.chance(0.2) ? r.int(8, 120) : 0
    const per = r.int(1, 6), km = Math.min(weekKm, 160)
    for (let w = 0; w < weeks; w++) for (let i = 0; i < per; i++) {
      const race = r.chance(0.02)
      const d = race ? r.pick([5, 10, 21.1]) : Math.max(1, Math.round((km / per) * (i === 0 ? 1.4 : 0.9) * (r.int(80, 115) / 100) * 10) / 10)
      runs.push({ date: day(today, -(pause + w * 7 + i + r.int(0, 1))), km: d, paceS: Math.round(easyS * (race ? 0.82 : r.int(93, 108) / 100)), race })
    }
  }

  const kind = r.pick(['10k', 'half', 'half', 'marathon', 'marathon'] as const)
  const ahead = r.next()
  const inDays = ahead < 0.05 ? r.int(-10, 6) : ahead < 0.25 ? r.int(7, 56) : ahead < 0.75 ? r.int(57, 182) : ahead < 0.97 ? r.int(183, 420) : r.int(421, 1200)
  const goalS = Math.round((KM[kind] * easyS * (r.int(75, 100) / 100)) / 60) * 60
  const goalTime = r.chance(0.45) ? '' : r.chance(0.12) ? r.pick(['schnell', '0:10', '0:12:00', '5:59', '6:00:00', '99', '25:00:00', '0:00', '3:5'])
    : kind === '10k' ? r.pick([mmss(goalS), mmss(goalS), hms(goalS)]) : r.pick([hms(goalS), hms(goalS).slice(0, 4)])
  return {
    now, form, runs, weekKm, easyS, wants: r.chance(0.12) ? 'base' : 'race', discards: r.chance(0.08),
    race: { name: r.pick(['Stadtlauf', 'Herbst-Halbmarathon', 'Mein erster Marathon', 'Ü50 „Lauf“ & Spaß 🏃', "O'Hara Run", 'x', '  Lauf  ', 'A'.repeat(40)]), date: day(today, inDays), kind, goalTime, otherMethod: r.chance(0.35) },
  }
}
