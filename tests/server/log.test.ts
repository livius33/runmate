// 12-06: errors reach the logs only through logText (lib/server/log.ts). A drizzle query error carries the SQL and its
// parameters in its message; logText keeps the driver's own message from the cause chain and never the parameters.
// The static check fails when a log call in app/ or lib/ prints an error's message or the error object itself.
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { logText } from '@/lib/server/log'

class DrizzleQueryError extends Error {
  constructor(query: string, params: unknown[], cause: Error) {
    super(`Failed query: ${query}\nparams: ${params.join(',')}`, { cause })
    this.name = 'DrizzleQueryError'
  }
}

describe('logText', () => {
  it('drizzle-Fehler: Treibermeldung aus der Ursache, nie Abfrage oder Parameter', () => {
    const pg = Object.assign(new Error('duplicate key value violates unique constraint "x_pkey"'), { code: '23505' })
    const t = logText(new DrizzleQueryError('insert into "health_days" values ($1, $2)', ['runner@example.com', 48], pg))
    expect(t).toBe('Error (23505): duplicate key value violates unique constraint "x_pkey"')
    expect(t).not.toMatch(/runner@example\.com|health_days|params/)
  })
  it('Hülle ohne Ursache: nur „query failed“', () => {
    expect(logText(Object.assign(new Error('Failed query: select 1\nparams: geheim'), { name: 'DrizzleQueryError' }))).toBe('DrizzleQueryError: query failed')
  })
  it('gewöhnliche Fehler: Name und Meldung, gekürzt; Nicht-Fehler neutral', () => {
    expect(logText(new TypeError('x is undefined'))).toBe('TypeError: x is undefined')
    expect(logText(new Error('a'.repeat(1000))).length).toBeLessThanOrEqual(320)
    expect(logText(new Error('boom params: secret'))).toBe('Error: boom')
    expect(logText('secret string')).toBe('non-error thrown')
    expect(logText(undefined)).toBe('unknown error')
  })
})

const ROOT = join(__dirname, '..', '..')
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f)
  if (statSync(p).isDirectory()) return f === 'vendor' || f === 'node_modules' ? [] : files(p)
  return /\.(ts|tsx)$/.test(f) ? [p] : []
})

describe('Log-Aufrufe', () => {
  it('kein Log-Aufruf gibt eine Fehlermeldung oder ein Fehlerobjekt direkt aus', () => {
    const bad: string[] = []
    for (const f of [...files(join(ROOT, 'app')), ...files(join(ROOT, 'lib'))]) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (!/console\.(error|warn|log|info)\(/.test(line)) return
        if (/\.message\b/.test(line) || /,\s*(err|error|e|cause)\s*\)/.test(line)) bad.push(`${relative(ROOT, f)}:${i + 1}`)
      })
    }
    expect(bad).toEqual([])
  })
})
