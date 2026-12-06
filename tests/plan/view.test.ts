// 18-01: the Plan page overview's data — week rows, block weeks, phases for the timeline.
import { describe, expect, it } from 'vitest'
import { blockPhases, planView, type BlockWeekRow } from '@/lib/plan/view'
import { activeBlock } from '@/lib/plan/blocks'
import { effectiveSessions } from '@/lib/plan/effective'

describe('planView', () => {
  it('Woche Mo–So mit heute, geplante und gelaufene km, Blockwochen', () => {
    const block = activeBlock(activeBlock('2026-01-01').weeks[3]?.start ?? '2026-01-01')
    const today = block.weeks[3].start
    const sessions = effectiveSessions({})
    const run = sessions.find((s) => s.date === today && (s.km ?? 0) > 0)
    const v = planView({ today, sessions, actualKm: new Map(run ? [[today, 5]] : []) })
    expect(v.week).toHaveLength(7)
    expect(v.week.filter((d) => d.isToday).map((d) => d.date)).toEqual([today])
    expect(v.week.every((d, i) => i === 0 || d.date > v.week[i - 1].date)).toBe(true)
    expect(v.weekNo).toBeGreaterThan(0)
    expect(v.blockWeeks.find((w) => w.current)?.start).toBe(today)
    expect(v.plannedKm).toBe(v.week.reduce((a, d) => a + (d.session?.km ?? 0), 0))
    if (run) expect(v.doneKm).toBe(5)
    if (v.next) expect(v.next.date > today).toBe(true)
  })

  it('Phasen: gleiche Schwerpunkte zusammen, "1/2"-Zusätze und Erläuterungen weg', () => {
    const w = (focus: string, past: boolean, current = false): BlockWeekRow => ({ no: 0, start: '', end: '', focus, planned: 0, done: 0, past, current })
    expect(blockPhases([w('Grundlage', true), w('Grundlage · Erholungswoche', true), w('Aufbau', false, true), w('Erholung 1/2: viel Ruhe', false), w('Erholung 2/2', false)]))
      .toEqual([{ name: 'Grundlage', weeks: 2, state: 'done' }, { name: 'Aufbau', weeks: 1, state: 'now' }, { name: 'Erholung', weeks: 2, state: 'next' }])
  })
})
