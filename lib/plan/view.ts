// What the Plan page overview shows (18-01): the current week as day rows, the block's weeks with planned and run km,
// the race countdown and the next session. Pure; the page passes in what it already computed.
import { addDays, differenceInCalendarDays, format, parseISO, startOfWeek } from 'date-fns'
import { activeBlock } from '@/lib/plan/blocks'
import type { PlanSession } from '@/lib/plan/types'

export interface DayRow { date: string; session?: PlanSession; actualKm: number; isToday: boolean; isPast: boolean }
export interface BlockWeekRow { no: number; start: string; end: string; focus: string; planned: number; done: number; past: boolean; current: boolean }
export interface PlanView {
  today: string
  week: DayRow[]
  weekNo: number                 // 1-based; 0 when today lies outside the block's weeks
  weeks: number
  focus?: string
  plannedKm: number
  doneKm: number
  blockWeeks: BlockWeekRow[]
  blockStart: string
  daysToRace: number
  next?: PlanSession             // the next day with a run after today
}

export function planView({ today, sessions, actualKm }: { today: string; sessions: PlanSession[]; actualKm: Map<string, number> }): PlanView {
  const block = activeBlock(today)
  const monday = startOfWeek(parseISO(today), { weekStartsOn: 1 })
  const week: DayRow[] = Array.from({ length: 7 }, (_, i) => {
    const date = format(addDays(monday, i), 'yyyy-MM-dd')
    return { date, session: sessions.find((s) => s.date === date), actualKm: actualKm.get(date) ?? 0, isToday: date === today, isPast: date < today }
  })
  // The block's weeks from its plan start; "Woche n von m" counts the weeks up to the race (as PlanHeader did).
  const shown = block.weeks.filter((w) => w.start >= block.planStart)
  const raceWeeks = shown.filter((w) => !w.recovery)
  const weekIdx = raceWeeks.findIndex((w) => w.start <= today && today <= w.end)
  const current = shown.find((w) => w.start <= today && today <= w.end)
  const sum = (from: string, to: string, f: (d: string) => number) => {
    let total = 0
    for (let d = parseISO(from); format(d, 'yyyy-MM-dd') <= to; d = addDays(d, 1)) total += f(format(d, 'yyyy-MM-dd'))
    return total
  }
  const plannedOn = (d: string) => sessions.find((s) => s.date === d)?.km ?? 0
  const blockWeeks = shown.map((w, i) => ({
    no: i + 1, start: w.start, end: w.end, focus: w.focus,
    planned: sum(w.start, w.end, plannedOn), done: sum(w.start, w.end, (d) => actualKm.get(d) ?? 0),
    past: w.end < today, current: w.start <= today && today <= w.end,
  }))
  return {
    today, week, weekNo: weekIdx + 1, weeks: raceWeeks.length, focus: current?.focus,
    plannedKm: week.reduce((a, d) => a + (d.session?.km ?? 0), 0),
    doneKm: week.reduce((a, d) => a + d.actualKm, 0),
    blockWeeks, blockStart: shown[0]?.start ?? today,
    daysToRace: differenceInCalendarDays(parseISO(block.race.date), parseISO(today)),
    next: sessions.find((s) => s.date > today && s.type !== 'rest' && !s.paused && (s.km ?? 0) > 0),
  }
}

// A block phase for the timeline: consecutive weeks with the same focus ("Erholung 1/2" and "2/2" are one phase).
export function blockPhases(weeks: BlockWeekRow[]) {
  const phases: { name: string; weeks: number; state: 'done' | 'now' | 'next' }[] = []
  for (const w of weeks) {
    const name = w.focus.split(/[:·(]/)[0].replace(/\s*\d\/\d$/, '').trim()
    const state = w.past ? 'done' : w.current ? 'now' : 'next'
    const last = phases[phases.length - 1]
    if (last && last.name === name) { last.weeks++; if (state === 'now' || (state === 'next' && last.state === 'done')) last.state = 'now' }
    else phases.push({ name, weeks: 1, state })
  }
  return phases
}
