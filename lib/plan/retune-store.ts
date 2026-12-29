// The first test run sets the paces of a live plan (generator/retune.ts): looked at with every engine run, written once.
import { setSettingJson, getSetting, compareAndSetSetting } from '@/lib/db/settings'
import { GOAL_DISTANCE } from './generator/draft'
import { fmtPace } from './generator/paces'
import { retune, testResult } from './generator/retune'
import { context, resolveTemplate } from './draft-store'
import { effectiveSessions, type Overrides } from './effective'
import type { EngineState } from './engine'
import { LIVE_BLOCKS_KEY, ensureLiveBlocks, parseLive, type StoredLive } from './live-blocks'
import { saveOverrides } from './load'
import type { DatedRun } from './pace-check'
import type { Pause } from './pause'

export async function applyFirstTest(a: { today: string; runs: DatedRun[]; manual: Overrides; state: EngineState; pauses: Pause[] }): Promise<{ manual: Overrides; state: EngineState } | null> {
  const { today } = a
  if (!(await ensureLiveBlocks()).some((b) => b.openTest)) return null          // nearly always: nothing more to read
  const raw = await getSetting(LIVE_BLOCKS_KEY), entries = parseLive(raw ?? undefined)
  const sessions = effectiveSessions(a.manual, a.state.overrides, { pauses: a.pauses, today })
  for (const entry of entries) {
    const { block } = entry
    const result = testResult({ block, sessions, runs: a.runs, today })
    if (!result || !entry.choice) continue
    const ctx = await context(today)
    const goal = ctx.goals.find((g) => g.id === block.goalId), distance = goal && GOAL_DISTANCE[goal.kind]
    const tuned = resolveTemplate(ctx, entry.choice.templateId)
    if (!distance || !tuned.ok) continue
    const r = retune({ block, result, template: tuned.template, distance, profile: ctx.profile, today })
    // The block last, and only if nobody changed it meanwhile: a run that stops halfway is simply repeated, and days
    // that already have their new pace stay as they are.
    const manual = r.edits(a.manual), at = new Date().toISOString(), key = `first-test:${block.id}:${block.openTest}`
    const state: EngineState = {
      ...a.state, overrides: r.edits(a.state.overrides),
      log: [...a.state.log.filter((c) => c.key !== key), {
        id: `${key}@${at}`, at, rule: 'first-test', key, before: {}, after: {}, status: 'info',
        reason: `Deine Tempi stehen: ${result.text}. Locker ${r.block.paces!.easy}/km, Schwelle ${r.block.paces!.threshold}/km, Renntempo ${fmtPace(r.block.race.goalPaceS)}/km.`,
      }],
    }
    if (JSON.stringify(manual) !== JSON.stringify(a.manual)) await saveOverrides(manual)
    await setSettingJson('plan_engine', state)
    const next: StoredLive = { v: 1, blocks: entries.map((e) => (e === entry ? { ...e, block: r.block } : e)) }
    if (!(await compareAndSetSetting(LIVE_BLOCKS_KEY, raw, JSON.stringify(next)))) return { manual, state }
    await ensureLiveBlocks(true)
    return { manual, state }                                                     // one plan per run; the next one follows
  }
  return null
}
