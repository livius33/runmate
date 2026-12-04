// 12-06: every JSON body of a signed-in route is read with a byte limit (256 KB), withUser answers 413 past it, and the
// collection routes refuse oversized collections before validation. No raw `req.json()` is left in app/api.
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { BodyTooLargeError, jsonBody, JSON_BODY_BYTES } from '@/lib/server/body'
import { parseAnswers } from '@/lib/runner-profile-questions'

const req = (body: string, headers: Record<string, string> = {}) => new Request('http://x/api', { method: 'PUT', body, headers })

describe('jsonBody', () => {
  it('JSON innerhalb der Grenze; leer oder kein JSON → Ersatzwert', async () => {
    expect(await jsonBody(req('{"a":1}'))).toEqual({ a: 1 })
    expect(await jsonBody(req('kein json'))).toBeNull()
    expect(await jsonBody(req(''), {})).toEqual({})
  })
  it('über der Grenze: BodyTooLargeError, auch ohne Content-Length', async () => {
    const big = JSON.stringify({ x: 'a'.repeat(JSON_BODY_BYTES) })
    await expect(jsonBody(req(big))).rejects.toBeInstanceOf(BodyTooLargeError)
    await expect(jsonBody(req('{}', { 'content-length': String(JSON_BODY_BYTES + 1) }))).rejects.toBeInstanceOf(BodyTooLargeError)
  })
})

describe('Sammlungen vor der Prüfung begrenzt', () => {
  it('Läuferprofil: mehr Schlüssel als Fragen werden abgewiesen', () => {
    const many = Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`k${i}`, 1]))
    expect(parseAnswers(many)).toEqual({ ok: false, error: 'Zu viele Antworten.' })
  })
})

describe('Routen', () => {
  it('keine Route liest den Body ungebremst mit req.json()', () => {
    const root = join(__dirname, '..', '..', 'app', 'api')
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : f === 'route.ts' ? [p] : [] })
    const raw = walk(root).filter((f) => /\b(req|request)\.json\(\)/.test(readFileSync(f, 'utf8'))).map((f) => relative(root, f))
    expect(raw).toEqual([])
  })
})
