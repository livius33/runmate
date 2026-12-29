// A tiny in-memory Postgres for the simulation: executes the few statement shapes the app's scoped queries produce
// (select … where col op $n and …, insert … on conflict, update … where, delete … where). Anything it does not know
// throws, so a query can never pass by silently returning nothing. No network, no real database.
import { is, getTableName, type Table } from 'drizzle-orm'
import { PgTable } from 'drizzle-orm/pg-core'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { setDbForTests } from '@/lib/db'
import * as schema from '@/lib/db/schema'
import { useFakeDb, type Query } from '../../scope/fake-db'

type Row = Record<string, unknown>
const TABLES = new Set<string>(Object.values(schema).flatMap((t) => (is(t, PgTable) ? [getTableName(t as Table)] : [])))
const KEYS: Record<string, string[]> = { settings: ['user_id', 'key'], user_profile: ['user_id'], consents: ['user_id', 'kind'], activities: ['user_id', 'id'] }

export interface SimulationDb { addRuns: (rows: Row[]) => void | Promise<void>; clear: () => void; restore: () => void }

// SIM_DATABASE_URL: the same runners against a real, local, throwaway Postgres with the app's schema (npm run db:migrate).
// Only on this machine: the simulation writes invented accounts and must never reach a hosted database.
export function realDb(url: string): SimulationDb {
  if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) throw new Error('SIM_DATABASE_URL: only a database on this machine')
  const pool = new Pool({ connectionString: url, max: 4 })
  setDbForTests(drizzle(pool, { schema }))
  return {
    addRuns: async (rows) => {
      for (const r of rows) await pool.query(`insert into activities (${Object.keys(r).join(', ')}) values (${Object.keys(r).map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(r))
    },
    clear: () => {}, restore: () => { setDbForTests(null); void pool.end() },
  }
}

export function memoryDb(): SimulationDb {
  const store = new Map<string, Row[]>()
  const rowsOf = (t: string) => { if (!store.has(t)) store.set(t, []); return store.get(t)! }
  const fail = (q: Query, why: string): never => { throw new Error(`memory-db: ${why}: ${q.sql}`) }

  // Flat AND conditions only; every one must be understood.
  function filter(q: Query, where: string | undefined): (r: Row) => boolean {
    if (!where) return () => true
    let rest = where
    const tests: ((r: Row) => boolean)[] = []
    const take = (re: RegExp, make: (m: RegExpMatchArray) => (r: Row) => boolean) => { rest = rest.replace(re, (...m) => { tests.push(make(m as unknown as RegExpMatchArray)); return '' }) }
    const p = (n: string) => q.params[Number(n) - 1]
    take(/"\w+"\."(\w+)" in \(([^)]*)\)/g, (m) => { const set = new Set(m[2].split(',').map((x) => p(x.trim().slice(1)))); const c = m[1]; return (r) => set.has(r[c]) })
    take(/"\w+"\."(\w+)" is (not )?null/g, (m) => { const c = m[1], not = !!m[2]; return (r) => (r[c] == null) !== not })
    take(/"\w+"\."(\w+)" (=|>=|<=|<>|>|<) \$(\d+)/g, (m) => {
      const c = m[1], op = m[2], v = p(m[3]) as string
      return (r) => { const x = r[c] as string; if (x == null) return false; return op === '=' ? x === v : op === '>=' ? x >= v : op === '<=' ? x <= v : op === '>' ? x > v : op === '<' ? x < v : x !== v }
    })
    if (rest.replace(/\band\b|[()\s]/g, '')) fail(q, `condition not understood (${rest})`)
    return (r) => tests.every((t) => t(r))
  }

  function run(q: Query): unknown[][] {
    const { sql } = q
    let m = /^select (.*?) from "(\w+)"(?: where (.*?))?(?: order by "\w+"\."(\w+)"( desc| asc)?)?(?: limit \$(\d+))?$/.exec(sql)
    if (m) {
      const [, list, table, where, order, dir, limit] = m
      if (!TABLES.has(table)) fail(q, 'unknown table')
      const cols = list.split(', ').map((c) => /^(?:"\w+"\.)?"(\w+)"$/.exec(c)?.[1] ?? fail(q, `column ${c}`))
      let rows = rowsOf(table).filter(filter(q, where))
      if (order) rows = [...rows].sort((a, b) => (String(a[order]) < String(b[order]) ? -1 : 1) * (dir?.trim() === 'desc' ? -1 : 1))
      if (limit) rows = rows.slice(0, Number(q.params[Number(limit) - 1]))
      return rows.map((r) => cols.map((c) => r[c] ?? null))
    }
    m = /^insert into "(\w+)" \(([^)]*)\) values \(([^)]*(?:\([^)]*\)[^)]*)*?)\)(?: on conflict (?:\([^)]*\) )?do (nothing|update set (.*?)))?(?: returning (.*))?$/.exec(sql)
    if (m) {
      const [, table, cols, vals, conflict, set, returning] = m
      const key = KEYS[table] ?? fail(q, 'no key for table')
      const names = cols.split(', ').map((c) => c.slice(1, -1)), values = vals.split(', ')
      const row: Row = {}
      names.forEach((c, i) => { row[c] = values[i] === 'default' ? null : q.params[Number(values[i].slice(1)) - 1] })
      const old = rowsOf(table).find((r) => key.every((k) => r[k] === row[k]))
      if (old && !conflict) fail(q, 'duplicate key')
      if (old && conflict === 'nothing') return []
      if (old) assign(q, old, set)
      else rowsOf(table).push(row)
      return returning ? [returning.split(', ').map((c) => (old ?? row)[c.replace(/"/g, '')])] : []
    }
    m = /^update "(\w+)" set (.*?) where (.*?)(?: returning (.*))?$/.exec(sql)
    if (m) {
      const [, table, set, where, returning] = m
      const hit = rowsOf(table).filter(filter(q, where))
      for (const r of hit) assign(q, r, set)
      return returning ? hit.map((r) => returning.split(', ').map((c) => r[c.replace(/"/g, '')])) : []
    }
    m = /^delete from "(\w+)" where (.*)$/.exec(sql)
    if (m) { const gone = filter(q, m[2]); store.set(m[1], rowsOf(m[1]).filter((r) => !gone(r))); return [] }
    return fail(q, 'statement not understood')
  }
  function assign(q: Query, row: Row, set: string) {
    const merge = /^"value" = \("settings"\."value"::jsonb \|\| \$(\d+)::jsonb\)::text$/.exec(set)
    if (merge) { row.value = JSON.stringify({ ...JSON.parse(String(row.value)), ...JSON.parse(String(q.params[Number(merge[1]) - 1])) }); return }
    for (const part of set.split(', ')) {
      const m = /^"(\w+)" = \$(\d+)$/.exec(part) ?? fail(q, `assignment ${part}`)
      row[m[1]] = q.params[Number(m[2]) - 1]
    }
  }

  const fake = useFakeDb((q) => run(q))
  return {
    addRuns: (rows: Row[]) => { rowsOf('activities').push(...rows) },
    clear: () => { store.clear(); fake.log.length = 0 },
    restore: fake.restore,
  }
}
