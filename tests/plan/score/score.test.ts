// `npm run score`: runmate makes 100 plans through the real onboarding, each is scored (score.ts) and then lived day by day
// with the plan engine (live.ts). Writes plans.txt (every plan, readable), result.json and summary.txt to SCORE_OUT.
// A report, not a gate: skipped in `npm test`.
import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { registerBuiltInBlocks } from '@/lib/plan/blocks'
import { freezeDraft } from '@/lib/plan/generator/freeze'
import { listMethodologies, listOwnBases } from '@/lib/plan/methodology/load'
import { memoryDb } from '../../onboarding/simulation/memory-db'
import { random } from '../../onboarding/simulation/people'
import { walk } from '../../onboarding/simulation/walk'
import { live, type Life } from './live'
import { LEVELS, runner, type Runner } from './runners'
import { paceAt } from '@/lib/plan/generator/vdot'
import { paceToS } from '@/lib/plan/format'
import { AREAS, score, sheet, type Finding, type Score } from './score'

const auth = vi.hoisted(() => ({ userId: '' }))
vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: auth.userId, sessionClaims: {} }), clerkClient: async () => ({}) }))

const COUNT = Number(process.env.SCORE_PLANS ?? 100), SEED = Number(process.env.SCORE_SEED ?? 1), OUT = process.env.SCORE_OUT ?? 'plan-score', TURN = Number(process.env.SCORE_TURN ?? 0)      // TURN 0–9: the same runners with the next scenario
interface Row { x: Runner; asked: string; got: string; refusals: string[]; s: Score; life: Life; unknown: boolean; assumedS: number; text: string }

describe.skipIf(!process.env.SCORE)('Trainingspläne bewerten', () => {
  it(`${COUNT} Pläne`, async () => {
    registerBuiltInBlocks([])
    vi.stubEnv('REQUIRE_HEALTH_CONSENT', '1'); vi.stubEnv('BILLING_ENABLED', ''); vi.stubEnv('ALLOWED_EMAILS', '')
    vi.useFakeTimers({ toFake: ['Date'] })
    const db = memoryDb(), rows: Row[] = [], none: string[] = [], templates = new Map([...listMethodologies().valid, ...listOwnBases().valid].map((m) => [m.id, m]))
    try {
      for (let id = 1; id <= COUNT; id++) {
        const x = runner(id, SEED), r = random(SEED * 104_729 + id)
        db.clear(); vi.setSystemTime(x.person.now); auth.userId = `score-${id}`
        const w = await walk(x.person, { ...r, chance: () => false }, auth.userId, db)      // never picks "ohne Ziel" while there is another way
        const who = `#${id} ${x.level}, ${x.age} J., VDOT ${x.vdot}, ${x.weekKm} km/Wo, längster ${x.longestKm}, ${x.days.length} Tage, weiß: ${x.knows}, Ziel: ${x.goal}`
        if (w.problems.length) none.push(`${who}: PROBLEM ${w.problems[0]}`)
        if (!w.plan) { none.push(`${who}: kein Plan (${w.end}) für ${x.kind} in ${x.weeks} Wochen: ${w.story[0] ?? ''}`); continue }
        const p = w.plan, kind = p.goal.kind as Runner['kind'], t = templates.get(p.templateId)!
        vi.setSystemTime(x.person.now)
        const s = score(p.draft, x, kind, p.goal.date)
        const life = live(x, freezeDraft(p.draft, p.goal, t.meta.name, t.params), p.view.profile as never, p.draft.goalFrom === 'assumed' ? Math.round(paceAt(x.vdot, 0.66)) : p.draft.paces.paces.easy, SEED, TURN, { draft: p.draft, template: t.params })
        const asked = `${x.kind} in ${x.weeks} Wo`, got = `${kind} ${p.templateId} ${p.draft.days.weeks.length} Wo`
        const list = (fs: Finding[]) => [...fs].sort((a, b) => b.points - a.points).map((f) => `  −${f.points} ${f.area}: ${f.code} (${f.text})`).join('\n')
        rows.push({ x, asked, got, refusals: w.refusals, s, life, unknown: p.draft.goalFrom === 'assumed', assumedS: p.draft.paces.paces.threshold, text: `${who}\n  wollte ${asked}, bekam ${got}${w.refusals.length ? ` nach Absage: ${w.story[0]}` : ''}\n  PLAN ${s.total}/100 · ANPASSUNG ${life.score}/100 (${life.scenario}: ${life.askedKm} von ${life.planKm} km gefordert, ${JSON.stringify(life.changes)})\n  Tempi: locker ${p.draft.paces.fmt.easy}, Schwelle ${p.draft.paces.fmt.threshold}, Rennen ${p.draft.paces.racePaceS} s/km\n${list(s.findings)}\n${list(life.findings)}\n${sheet(p.draft)}\n  Hinweise: ${p.draft.warnings.map((q) => q.text).join(' | ')}\n  Engine: ${life.log.slice(0, 6).join('\n          ')}` })
      }
    } finally { db.restore(); vi.useRealTimers(); vi.unstubAllEnvs() }

    const mean = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : 0)
    const by = (title: string, key: (q: Row) => string) => { const g = Map.groupBy(rows, key); return `${title}\n${[...g].sort((a, b) => a[0].localeCompare(b[0], 'de')).map(([k, v]) => `  ${k.padEnd(34)} ${String(v.length).padStart(3)} Pläne · Plan ${mean(v.map((q) => q.s.total))} · Anpassung ${mean(v.map((q) => q.life.score))}`).join('\n')}` }
    const codes = new Map<string, { n: number; points: number; ids: number[]; area: string; ex: string }>()
    for (const q of rows) for (const f of [...q.s.findings, ...q.life.findings]) { const c = codes.get(f.code) ?? { n: 0, points: 0, ids: [], area: f.area, ex: f.text }; c.n++; c.points += f.points; c.ids.push(q.x.id); codes.set(f.code, c) }
    const summary = [`${rows.length} Pläne, Seed ${SEED} · Plan im Schnitt ${mean(rows.map((q) => q.s.total))} (${Math.min(...rows.map((q) => q.s.total))}–${Math.max(...rows.map((q) => q.s.total))}) · Anpassung ${mean(rows.map((q) => q.life.score))}`,
      `Bereiche: ${Object.entries(AREAS).map(([a, max]) => `${a} ${mean(rows.map((q) => q.s.areas[a]))}/${max}`).join(' · ')}`,
      by('Niveau', (q) => `${LEVELS.indexOf(q.x.level) + 1} ${q.x.level}`), by('Distanz', (q) => q.got.split(' ')[0]), by('Methode', (q) => q.got.split(' ')[1]), by('Alter', (q) => (q.x.age < 40 ? 'unter 40' : q.x.age < 60 ? '40–59' : 'ab 60')), by('Lauftage', (q) => `${q.x.days.length}`), by('runmate weiß', (q) => q.x.knows), by('Szenario', (q) => q.life.scenario),
      `Schwellentempo ohne bekannte Zeit (Abweichung vom wahren Tempo, + = zu langsam)\n${rows.filter((q) => q.unknown).map((q) => { const real = paceAt(q.x.vdot, 0.88), off = (p: number) => `${Math.round((p / real - 1) * 100)} %`; return `  #${q.x.id} ${q.x.level}, ${q.x.age} J., ${q.x.weekKm} km: Annahme ${off(q.assumedS)}, nach dem Test ${q.life.tuned ? off(paceToS(q.life.tuned.threshold)) : 'kein Ergebnis'}` }).join('\n')}`,
      `Abzüge\n${[...codes].sort((a, b) => b[1].points - a[1].points).map(([k, c]) => `  ${String(Math.round(c.points)).padStart(4)} P · ${String(c.n).padStart(3)}× ${c.area}: ${k} [${c.ids.slice(0, 8).join(',')}] ${c.ex}`).join('\n')}`,
      `Ohne Plan / Probleme\n${none.map((q) => `  ${q}`).join('\n')}`].join('\n\n')
    mkdirSync(OUT, { recursive: true })
    writeFileSync(`${OUT}/summary.txt`, summary); writeFileSync(`${OUT}/plans.txt`, rows.map((q) => q.text).join('\n\n'))
    writeFileSync(`${OUT}/result.json`, JSON.stringify(rows.map(({ x: { person: _, ...x }, text: _t, ...q }) => ({ ...x, ...q })), null, 1))
    process.stderr.write(`${summary}\n\n${OUT}/plans.txt\n`)
    expect(rows.length).toBeGreaterThan(COUNT * 0.8)
  }, 600_000)
})
