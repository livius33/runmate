// Scores a finished plan as a coach would read it: 100 points minus deductions, each with a reason. The numbers are written
// out here on purpose and come from common coaching practice (Daniels, Pfitzinger, Hansons, Lydiard, 80/20), not from the
// generator's constants: a wrong constant must cost points, not repeat itself. A score ranks plans and shows patterns; it
// does not prove that a plan makes anybody faster.
import { addDays, differenceInCalendarDays, format, getISODay, parseISO } from 'date-fns'
import type { Draft } from '@/lib/plan/generator/draft'
import { paceAt, racePaceAt } from '@/lib/plan/generator/vdot'
import { paceToS, qualityKm } from '@/lib/plan/format'
import type { PlanSession } from '@/lib/plan/types'
import { KM, type Runner } from './runners'
import type { RaceKind } from '@/lib/onboarding/race-plan'

export const AREAS = { Umfang: 18, Longrun: 20, Intensität: 16, Rennspezifik: 14, Erholung: 14, Tempi: 10, Alltag: 8 } as const
export type Area = keyof typeof AREAS | 'Anpassung'
export interface Finding { area: Area; code: string; points: number; text: string }
export interface Score { total: number; areas: Record<string, number>; findings: Finding[] }

const isRun = (s: PlanSession) => s.type !== 'rest' && s.type !== 'race' && (s.km ?? 0) > 0
const day = (d: string, n: number) => format(addDays(parseISO(d), n), 'yyyy-MM-dd')
const gap = (a: string, b: string) => differenceInCalendarDays(parseISO(b), parseISO(a))
const r1 = (n: number) => Math.round(n * 10) / 10
const pace = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

export function score(d: Draft, x: Runner, kind: RaceKind, raceDate: string): Score {
  const findings: Finding[] = []
  const lose = (area: Area, code: string, points: number, text: string) => { if (points >= 0.5) findings.push({ area, code, points: r1(points), text }) }
  const easyS = d.paces.paces.easy, all = d.workouts.sessions.filter(isRun)
  const q = (s: PlanSession) => (s.pace ? Math.min(qualityKm(s), s.km!) : 0)
  const qMin = (s: PlanSession) => (s.pace ? (q(s) * paceToS(s.pace)) / 60 : 0)
  const min = (s: PlanSession) => qMin(s) + ((s.km! - q(s)) * easyS) / 60
  const hills = (s: PlanSession) => /bergauf/.test(s.notes ?? '')
  const hard = (s: PlanSession) => qMin(s) >= 6 || hills(s) || !!s.feel
  const weeks = d.days.weeks.map((w, i) => ({ ...w, i, kind: d.skeleton.weeks[i]?.kind, phase: d.skeleton.weeks[i]?.phase, runs: all.filter((s) => s.date >= w.start && s.date <= w.end) }))
    .map((w) => ({ ...w, sum: w.runs.reduce((t, s) => t + s.km!, 0), min: w.runs.reduce((t, s) => t + min(s), 0), hard: w.runs.filter(hard) }))
  const n = weeks.length, before = weeks.filter((w) => w.phase !== 'taper' && w.i < n - 1), load = before.filter((w) => w.kind === 'load'), taper = weeks.filter((w) => w.phase === 'taper' || w.i === n - 1)
  const peak = Math.max(...weeks.map((w) => w.sum)), now = x.weekKm, vdotNow = x.vdot
  const long = all.reduce((a, s) => (s.km! > (a?.km ?? 0) ? s : a), all[0])
  const daysN = x.days.length, novice = x.level === 'Neuling' || x.level === 'Einsteiger'

  // ── Umfang ──
  const first = weeks[0].sum
  if (first < now * 0.8 && now - first > 2) lose('Umfang', 'Start weit unter dem heutigen Umfang', Math.min(5, (0.8 - first / now) * 20 + 1), `Woche 1: ${r1(first)} km bei ${now} km heute`)
  if (first > now * 1.15 + 2) lose('Umfang', 'Start über dem heutigen Umfang', Math.min(6, (first / now - 1.15) * 15 + 2), `Woche 1: ${r1(first)} km bei ${now} km heute`)
  // What a coach would build towards in this time: up to 1.5 × today, enough for the distance, about 6 % a load week.
  const enough = { '10k': 45, half: 60, marathon: 80 }[kind], reach = Math.min(now * 1.6, now * Math.pow(1.045, before.length) + 2, Math.max(enough, now * 1.05), Math.max(now, daysN * (kind === 'marathon' ? 17 : 14.5)))
  if (peak < reach * 0.88) lose('Umfang', 'Umfang wächst zu wenig', Math.min(8, (0.88 - peak / reach) * 40 + 1), `Spitze ${r1(peak)} km von ${now} km in ${before.length} Aufbauwochen, möglich wären etwa ${Math.round(reach)}`)
  if (peak > now * 2 && peak > 30) lose('Umfang', 'Umfang mehr als verdoppelt', Math.min(8, (peak / now - 2) * 10 + 2), `Spitze ${r1(peak)} km von ${now} km`)
  let high = now
  for (const w of before) { if (w.sum > high * 1.15 + 2) lose('Umfang', 'Wochensprung über 15 %', Math.min(4, 1.5 + (w.sum / high - 1.15) * 15), `Woche ${w.i + 1}: ${r1(high)} → ${r1(w.sum)} km`); high = Math.max(high, w.sum) }
  const topWeek = weeks.findIndex((w) => w.sum >= peak - 0.1), raceWeeks = n - 1 - topWeek
  if (n >= 10 && raceWeeks > 8) lose('Umfang', 'Spitze viel zu früh', 3, `höchste Woche ${raceWeeks} Wochen vor der Rennwoche`)

  // ── Longrun ──
  const longMin = min(long), longs = weeks.map((w) => w.runs.reduce((t, s) => Math.max(t, s.km!), 0))
  const want = { '10k': Math.min(14, 95 * 60 / easyS), half: Math.min(19, 130 * 60 / easyS), marathon: Math.min(30, 185 * 60 / easyS) }[kind]
  if (long.km! < want * 0.95) lose('Longrun', `Längster Lauf zu kurz (${kind})`, Math.min(11, (1 - long.km! / want) * 32), `${long.km} km (${Math.round(longMin)} min), sinnvoll etwa ${r1(want)} km`)
  const maxMin = kind === 'marathon' ? 215 : kind === 'half' ? 170 : 130
  if (longMin > maxMin) lose('Longrun', 'Längster Lauf dauert zu lang', Math.min(8, (longMin - maxMin) / 6 + 2), `${long.km} km = ${Math.round(longMin)} min`)
  if (kind !== '10k') { const big = longs.filter((k) => k >= long.km! * 0.88).length; const need = Math.min(kind === 'marathon' ? 4 : 3, Math.floor(before.length / 3)); if (big < need) lose('Longrun', 'Zu wenige lange Läufe nahe am längsten', (need - big) * 2, `${big} Läufe ab ${r1(long.km! * 0.88)} km, sinnvoll ${need}`) }
  const toRace = gap(long.date, raceDate), lo = { '10k': 7, half: 10, marathon: 16 }[kind], hi = { '10k': 42, half: 35, marathon: 38 }[kind]
  if (toRace < lo) lose('Longrun', 'Längster Lauf zu nah am Rennen', 5, `${toRace} Tage vorher`)
  else if (n > 9 && !weeks.some((w, i) => longs[i] >= long.km! * 0.95 && gap(w.end, raceDate) <= hi)) lose('Longrun', 'Längster Lauf zu früh', 3, `letzter langer Lauf mehr als ${hi} Tage vorher`)
  const fat = before.filter((w) => w.runs.length > 2 && Math.max(...w.runs.map((s) => s.km!)) > w.sum * 0.52)
  if (fat.length) lose('Longrun', 'Longrun über der Hälfte der Woche', Math.min(5, 1 + fat.length * 0.7), `${fat.length} Wochen, z. B. ${Math.max(...fat[0].runs.map((s) => s.km!))} von ${r1(fat[0].sum)} km`)
  const small = load.filter((w) => w.runs.length > 2 && Math.max(...w.runs.map((s) => s.km!)) < (w.sum / w.runs.length) * 1.2)
  if (small.length > load.length * 0.25) lose('Longrun', 'Longrun kaum länger als die anderen Läufe', Math.min(5, 1 + small.length * 0.5), `${small.length} von ${load.length} Belastungswochen, z. B. ${small[0].runs.map((s) => s.km).join('/')}`)
  for (const s of all) {
    const prior = Math.max(gap(weeks[0].start, s.date) <= 30 ? x.longestKm : 0, ...all.filter((o) => o.date < s.date && gap(o.date, s.date) <= 30).map((o) => o.km!))
    if (s.km! > prior * 1.15 + 1.5) { lose('Longrun', 'Einzelner Lauf springt über 15 %', Math.min(4, 1.5 + (s.km! / prior - 1.15) * 8), `${s.date}: ${s.km} km nach höchstens ${prior} km`); break }
  }

  // ── Intensität ──
  const qTime = load.reduce((t, w) => t + w.runs.reduce((a, s) => a + qMin(s) + (hills(s) ? 8 : 0), 0), 0), tTime = load.reduce((t, w) => t + w.min, 0), share = qTime / Math.max(1, tTime)
  if (share > 0.23) lose('Intensität', 'Zu viel Tempo', Math.min(6, (share - 0.23) * 60 + 1), `${Math.round(share * 100)} % der Zeit in den Belastungswochen`)
  const ready = load.filter((w) => w.sum >= 24 && daysN >= 3 && w.i > 1), without = ready.filter((w) => !w.hard.length)
  if (ready.length > 2 && without.length > ready.length * 0.35) lose('Intensität', 'Viele Belastungswochen ohne Tempo', Math.min(6, (without.length / ready.length) * 7), `${without.length} von ${ready.length} Wochen ab 24 km`)
  if (!novice && share < 0.07 && ready.length > 2) lose('Intensität', 'Zu wenig Tempo für das Niveau', Math.min(5, (0.07 - share) * 80 + 1), `${Math.round(share * 100)} % der Zeit`)
  const hardDates = all.filter(hard).map((s) => s.date), adjacent = hardDates.filter((x1) => hardDates.includes(day(x1, 1)))
  if (adjacent.length) lose('Intensität', 'Zwei harte Tage hintereinander', Math.min(6, 2 + adjacent.length), `${adjacent.length}×, z. B. ${adjacent[0]}`)
  const cap = x.age >= 60 ? 2 : novice ? 2 : 3, many = weeks.filter((w) => w.hard.length > cap)
  if (many.length) lose('Intensität', x.age >= 60 ? 'Mehr als 2 harte Tage pro Woche ab 60' : 'Zu viele harte Tage pro Woche', Math.min(6, 1.5 + many.length * 0.6), `${many.length} Wochen mit ${Math.max(...many.map((w) => w.hard.length))}`)
  const thr = all.filter((s) => /Schwelle|Tempolauf/.test(s.title) && q(s) > 0), tiny = thr.filter((s) => qMin(s) < 12), big = all.filter((s) => s.type !== 'long' && qMin(s) > (/Marathon/.test(s.title) ? 85 : /Halb/.test(s.title) ? 62 : /Intervall/.test(s.title) ? 32 : 48))
  if (thr.length > 2 && tiny.length > thr.length * 0.4) lose('Intensität', 'Schwellenblöcke zu kurz für einen Reiz', Math.min(4, 1 + (tiny.length / thr.length) * 3), `${tiny.length} von ${thr.length} unter 12 min, z. B. ${tiny[0].notes?.split('.')[0]}`)
  if (big.length) lose('Intensität', 'Tempoblöcke zu lang', Math.min(5, 1.5 + big.length * 0.7), `${big.length}×, z. B. ${big[0].title} ${Math.round(qMin(big[0]))} min`)
  const vo2 = all.filter((s) => /Intervall/.test(s.title) && q(s) > 0), repS = vo2.map((s) => ({ s, one: (Number(/(\d+(?:,\d+)?) km @/.exec(s.notes ?? '')?.[1].replace(',', '.') ?? 0) * paceToS(s.pace!)) / 60 }))
  const longRep = repS.filter((v) => v.one > 5.6), single = repS.filter((v) => !/×/.test(v.s.notes ?? ''))
  if (longRep.length > vo2.length * 0.3 && longRep.length) lose('Intensität', 'VO2max-Wiederholungen länger als 5½ min', Math.min(3.5, 1 + longRep.length * 0.4), `${longRep.length}×, z. B. ${longRep[0].s.notes?.split('.')[0]} (${r1(longRep[0].one)} min je Wdh.)`)
  if (single.length > 1) lose('Intensität', 'Intervalle mit nur einer Wiederholung', Math.min(3, 1 + single.length * 0.4), `${single.length}×, z. B. ${single[0].s.notes?.split('.')[0]}`)

  const few = load.filter((w) => w.runs.length <= 3 && w.hard.length + (w.runs.some((s) => s.type === 'long') ? 1 : 0) >= w.runs.length && w.hard.some((s) => s.type !== 'long') && w.hard.length > 1)
  if (few.length > 1) lose('Intensität', 'Woche ohne einen einzigen lockeren Lauf', Math.min(4, 1 + few.length * 0.4), `${few.length} Wochen, nur harte Einheiten und Longrun`)
  const twice = weeks.filter((w) => w.sum < 32 && w.hard.length > 1)
  if (x.level === 'Neuling' && twice.length > 1) lose('Intensität', 'Neuling mit zwei harten Tagen pro Woche', Math.min(4, 1 + twice.length * 0.4), `${twice.length} Wochen unter 32 km`)
  // ── Rennspezifik ──
  const race = d.paces.racePaceS, late = all.filter((s) => gap(s.date, raceDate) <= 63), atRace = late.filter((s) => s.pace && Math.abs(paceToS(s.pace) - race) <= race * 0.025)
  const raceKm = atRace.reduce((t, s) => t + q(s), 0), needKm = { '10k': 6, half: 14, marathon: 28 }[kind] * Math.min(1, peak / { '10k': 30, half: 40, marathon: 55 }[kind])
  if (raceKm < needKm) lose('Rennspezifik', `Zu wenig Renntempo (${kind})`, Math.min(6, (1 - raceKm / needKm) * 6), `${r1(raceKm)} km im Renntempo in den letzten 9 Wochen, sinnvoll ab ${Math.round(needKm)}`)
  if (kind === 'marathon' && !atRace.some((s) => s.type === 'long')) lose('Rennspezifik', 'Marathon ohne Renntempo im Longrun', 2.5, 'kein langer Lauf mit Renntempo')
  const kinds = new Set(all.filter((s) => hard(s) && s.type !== 'long').map((s) => s.title)), sessionsN = all.filter((s) => hard(s) && s.type !== 'long').length
  if (sessionsN >= 6 && kinds.size < 3) lose('Rennspezifik', 'Kaum Abwechslung bei den harten Einheiten', kinds.size === 1 ? 3 : 1.5, `${sessionsN} Einheiten, nur ${[...kinds].join(', ')}`)
  const same = new Map<string, number>(); for (const s of all) if (hard(s)) same.set(`${s.title}: ${s.notes?.split('.')[0]}`, (same.get(`${s.title}: ${s.notes?.split('.')[0]}`) ?? 0) + 1)
  const top = [...same].sort((a, b) => b[1] - a[1])[0]
  if (top && top[1] >= 5) lose('Rennspezifik', 'Dieselbe Einheit immer wieder', Math.min(3, 1 + (top[1] - 5) * 0.4), `${top[1]}× „${top[0]}“`)
  if (repS.length >= 4 && repS.every((v) => /\d+ × 1 km @|(^|→ )1 km @/.test(v.s.notes ?? ''))) lose('Rennspezifik', 'Intervalle immer 1-km-Wiederholungen', 1.5, `${repS.length} Einheiten, alle mit 1 km`)
  const thirds = [load.slice(0, Math.ceil(load.length / 3)), load.slice(-Math.ceil(load.length / 3))].map((ws) => ws.reduce((t, w) => t + w.runs.reduce((a, s) => a + qMin(s), 0), 0) / Math.max(1, ws.length))
  if (load.length >= 6 && sessionsN >= 5 && thirds[1] < thirds[0] * 1.1) lose('Rennspezifik', 'Harte Einheiten steigern sich nicht', 2.5, `${Math.round(thirds[0])} → ${Math.round(thirds[1])} min Tempo pro Woche`)
  if (kind === '10k' && !vo2.length && sessionsN >= 4) lose('Rennspezifik', '10 km ohne Intervalle', 2, '')

  // ── Erholung ──
  let row = 0, longest = 0, prev = 0
  for (const w of before) { if (prev && w.sum < prev * 0.9) { row = 0 } else row++; prev = w.sum; longest = Math.max(longest, row) }
  const rowMax = x.age >= 55 || novice ? 4 : 5
  if (longest > rowMax) lose('Erholung', x.age >= 55 ? 'Zu selten leichte Wochen für das Alter' : 'Zu selten leichte Wochen', Math.min(5, 2 + (longest - rowMax)), `${longest} Wochen ohne Entlastung`)
  const cut = before.filter((w) => w.kind === 'recovery'), deep = cut.filter((w) => w.i && w.sum < weeks[w.i - 1].sum * 0.62)
  if (deep.length) lose('Erholung', 'Leichte Woche zu leicht', Math.min(3, 1 + deep.length * 0.5), `${deep.length}×, z. B. ${r1(weeks[deep[0].i - 1].sum)} → ${r1(deep[0].sum)} km`)
  const last = weeks[n - 1].sum
  if (last > peak * 0.55) lose('Erholung', 'Rennwoche zu voll', 3, `${r1(last)} km bei Spitze ${r1(peak)} km`)
  if (last < peak * 0.12 && daysN > 2) lose('Erholung', 'Rennwoche fast leer', 1.5, `${r1(last)} km bei Spitze ${r1(peak)} km`)
  const tw = taper.length, wantT = kind === 'marathon' ? [2, 3] : kind === 'half' ? [1, 2] : [1, 2]
  if (n >= 8 && tw < wantT[0]) lose('Erholung', `Taper zu kurz (${kind})`, 4, `${tw} Woche(n)`)
  if (tw > wantT[1] + 1) lose('Erholung', 'Taper zu lang', 2, `${tw} Wochen`)
  const lastHard = all.filter((s) => hard(s) && qMin(s) > 12).at(-1), lastLong = all.filter((s) => s.km! >= long.km! * 0.75).at(-1)
  if (lastHard && gap(lastHard.date, raceDate) < (qMin(lastHard) > 20 ? 4 : 3)) lose('Erholung', 'Harte Einheit kurz vor dem Rennen', 3, `${gap(lastHard.date, raceDate)} Tage vorher ${Math.round(qMin(lastHard))} min ${lastHard.title}, ${lastHard.km} km`)
  if (lastLong && gap(lastLong.date, raceDate) < (kind === 'marathon' ? 13 : 7)) lose('Erholung', 'Langer Lauf kurz vor dem Rennen', 3, `${gap(lastLong.date, raceDate)} Tage vorher ${lastLong.km} km`)
  const eve = all.find((s) => s.date === day(raceDate, -1)); if (eve && eve.km! > 6) lose('Erholung', 'Am Tag vor dem Rennen zu viel', 1.5, `${eve.km} km`)
  if (x.age >= 60 && before.some((w) => new Set(w.runs.map((s) => s.date)).size === 7)) lose('Erholung', 'Ab 60 kein Ruhetag', 3, 'Wochen mit 7 Lauftagen')

  // ── Tempi (against what the runner can really do) ──
  const okEasy = [paceAt(vdotNow, 0.74), paceAt(vdotNow, 0.59)]
  if (easyS < okEasy[0]) lose('Tempi', 'Lockeres Tempo zu schnell', Math.min(5, ((okEasy[0] - easyS) / easyS) * 60 + 1), `${pace(easyS)} statt höchstens ${pace(okEasy[0])}/km (weiß: ${x.knows}, Ziel: ${x.goal})`)
  if (easyS > okEasy[1]) lose('Tempi', 'Lockeres Tempo zu langsam', Math.min(4, ((easyS - okEasy[1]) / easyS) * 40 + 1), `${pace(easyS)} statt mindestens ${pace(okEasy[1])}/km (weiß: ${x.knows}, Ziel: ${x.goal})`)
  const tTrue = paceAt(vdotNow, 0.88), tPlan = d.paces.paces.threshold, off = tPlan / tTrue - 1
  if (off < -0.04) lose('Tempi', 'Schwellentempo zu schnell', Math.min(5, -off * 45), `${pace(tPlan)} statt ${pace(tTrue)}/km (weiß: ${x.knows}, Ziel: ${x.goal})`)
  if (off > 0.05) lose('Tempi', 'Schwellentempo zu langsam', Math.min(4, off * 30), `${pace(tPlan)} statt ${pace(tTrue)}/km (weiß: ${x.knows}, Ziel: ${x.goal})`)
  const raceTrue = racePaceAt(vdotNow, KM[kind]), warned = d.warnings.some((w) => /über deiner aktuellen Form/.test(w.text))
  if (x.goal === 'unrealistisch' && x.knows !== 'nichts' && !warned && race < raceTrue * 0.93) lose('Tempi', 'Unrealistisches Ziel ohne Hinweis', 3, `Ziel ${pace(race)}, Form ${pace(raceTrue)}/km (weiß: ${x.knows})`)

  // ── Alltag ──
  const short = all.filter((s) => min(s) < 18 && gap(s.date, raceDate) > 7)
  if (short.length > all.length * 0.12) lose('Alltag', 'Viele Läufe unter 18 Minuten', Math.min(3, 1 + (short.length / all.length) * 6), `${short.length} von ${all.length}, z. B. ${short[0].km} km`)
  const fewer = load.filter((w) => w.runs.length < Math.min(daysN, 6) - (w.sum < 20 ? 1 : 0))
  if (fewer.length > load.length * 0.3) lose('Alltag', 'Gewählte Lauftage bleiben leer', Math.min(3, 1 + (fewer.length / load.length) * 2), `${fewer.length} von ${load.length} Belastungswochen, z. B. ${fewer[0].runs.length} statt ${daysN} Läufe`)
  const wrong = weeks.slice(0, -1).filter((w) => { const l = w.runs.find((s) => s.type === 'long'); return l && getISODay(parseISO(l.date)) !== x.person.form.longRunDay })
  if (wrong.length) lose('Alltag', 'Longrun nicht am gewünschten Tag', Math.min(3, wrong.length * 0.5), `${wrong.length} Wochen`)
  const work = all.filter((s) => { const wd = getISODay(parseISO(s.date)); return wd < 6 && min(s) > 105 && wd !== x.person.form.longRunDay })
  if (work.length > 2 && x.level !== 'Leistung') lose('Alltag', 'Unter der Woche über 1:45 h', Math.min(3, 1 + work.length * 0.2), `${work.length}×, z. B. ${work[0].title} ${work[0].km} km = ${Math.round(min(work[0]))} min`)
  const flat = load.filter((w) => { const e = w.runs.filter((s) => s.type !== 'long' && !hard(s)).map((s) => s.km!); return w.sum >= 55 && e.length >= 3 && Math.max(...e) - Math.min(...e) <= 1.5 })
  if (flat.length > load.length * 0.5) lose('Alltag', 'Alle lockeren Tage gleich lang', 2, `${flat.length} von ${load.length} Belastungswochen, z. B. ${flat[0].runs.map((s) => s.km).join('/')}`)
  const flips = load.slice(1).filter((w, i) => Math.abs(w.runs.length - load[i].runs.length) >= 2).length
  if (flips > 2) lose('Alltag', 'Zahl der Läufe springt von Woche zu Woche', Math.min(2, flips * 0.5), `${flips}×`)

  const areas = Object.fromEntries(Object.entries(AREAS).map(([a, max]) => [a, r1(Math.max(0, max - findings.filter((f) => f.area === a).reduce((t, f) => t + f.points, 0)))]))
  return { total: Math.round(Object.values(areas).reduce((a, b) => a + b, 0)), areas, findings }
}

// The plan in one line per week, to read it.
export function sheet(d: Draft): string {
  return d.days.weeks.map((w, i) => {
    const runs = d.workouts.sessions.filter((s) => s.date >= w.start && s.date <= w.end && s.type !== 'rest')
    return `  ${String(i + 1).padStart(2)} ${d.skeleton.weeks[i].phase.slice(0, 2)}/${d.skeleton.weeks[i].kind.slice(0, 2)} ${String(w.km).padStart(5)} | ${runs.map((s) => `${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'][getISODay(parseISO(s.date)) - 1]}${s.type === 'race' ? ' RENNEN' : ` ${s.type === 'long' ? 'L' : s.type === 'recovery' ? 'r' : ''}${s.km}${s.pace || /bergauf|Mittel/.test(s.notes ?? '') ? ` [${s.title.slice(0, 9)} ${s.pace ? (s.notes?.split('→').slice(1, 2).join('').trim() ?? '') : ''}]` : ''}`}`).join(' · ')}`
  }).join('\n')
}
