// Invented runners through the whole onboarding: 240 in every `npm test`, 1000 with `npm run simulate` (prints a summary;
// SIM_RUNNERS and SIM_SEED change number and people). SIM_ONLY=<number> repeats one runner and prints everything.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { registerBuiltInBlocks } from '@/lib/plan/blocks'
import { memoryDb, realDb, type SimulationDb } from './memory-db'
import { person, random } from './people'
import { walk, type Walk } from './walk'

const auth = vi.hoisted(() => ({ userId: '' }))
vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: auth.userId, sessionClaims: {} }), clerkClient: async () => ({}) }))

const COUNT = Number(process.env.SIM_RUNNERS ?? 240), SEED = Number(process.env.SIM_SEED ?? 1)
const ONLY = process.env.SIM_ONLY ? Number(process.env.SIM_ONLY) : null
const generic = (s: string) => s.replace(/\(.*?\)/g, '(…)').replace(/\d{4}-\d{2}-\d{2}/g, '<Tag>').replace(/\d+(?:[.,]\d+)?/g, '#').slice(0, 150)

export function simulate(part: number, parts: number) {
  describe(`${COUNT} Läufer durch die Einrichtung (Teil ${part} von ${parts}, Seed ${SEED})`, () => {
    let db: SimulationDb
    beforeAll(() => {
      registerBuiltInBlocks([])                       // the app itself starts without the example block
      vi.stubEnv('REQUIRE_HEALTH_CONSENT', '1'); vi.stubEnv('BILLING_ENABLED', ''); vi.stubEnv('ALLOWED_EMAILS', '')
      vi.useFakeTimers({ toFake: ['Date'] })
      db = process.env.SIM_DATABASE_URL ? realDb(process.env.SIM_DATABASE_URL) : memoryDb()
    })
    afterAll(() => { db.restore(); vi.useRealTimers(); vi.unstubAllEnvs() })

    it('jeder bekommt einen brauchbaren Plan oder eine Grundlage', async () => {
      const all: (Walk & { id: number })[] = []
      for (let id = 1; id <= COUNT; id++) {
        if (ONLY != null ? id !== ONLY : id % parts !== part - 1) continue
        const r = random(SEED * 1_000_003 + id), p = person(r)
        db.clear(); vi.setSystemTime(p.now); auth.userId = `sim-${SEED}-${id}`
        const w = await walk(p, r, auth.userId, db)
        all.push({ id, ...w })
        if (ONLY != null) console.log(JSON.stringify({ person: { ...p, runs: p.runs.length }, ...w }, null, 1))
      }
      const count = (xs: string[]) => [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1])
      const failed = all.filter((w) => w.problems.length)
      const kinds = new Map<string, { n: number; ids: number[]; text: string }>()
      for (const w of failed) for (const key of new Set(w.problems.map(generic))) {
        const k = kinds.get(key) ?? { n: 0, ids: [], text: w.problems.find((x) => generic(x) === key)! }
        k.n++; if (k.ids.length < 4) k.ids.push(w.id); kinds.set(key, k)
      }
      const report = [...kinds.values()].sort((a, b) => b.n - a.n).map((k) => `${k.n}× [${k.ids.join(', ')}] ${k.text.slice(0, 420)}`)
      if (process.env.SIM_LOG) process.stderr.write([`Teil ${part}: ${all.length} Läufer, ${failed.length} mit Problemen. Ende: ${count(all.map((w) => w.end)).map(([k, n]) => `${k} ${n}`).join(', ')}`,
        `Ablehnungen: ${count(all.flatMap((w) => w.refusals)).slice(0, 14).map(([k, n]) => `${k} ${n}`).join(' | ')}`, ...report].join('\n') + '\n')
      expect(report, `Wiederholen: SIM_SEED=${SEED} SIM_ONLY=<Nummer> npm run simulate`).toEqual([])
    }, 600_000)
  })
}
