import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

// The product is always written "runmate" (CLAUDE.md). Scans the sources for the other spellings.
const ROOT = process.cwd()
const BAD = /RunMate|Runmate|RUNMATE/
const EXTENSIONS = /\.(tsx?|mts|mjs|md|json|css|svg)$/

// Justified exceptions: "file:line-substring" pairs that must keep the old spelling.
const ALLOWED: { file: string; contains: string; why: string }[] = [
  { file: 'lib/calendar/ics.ts', contains: 'PRODID', why: 'calendar identifier, changing it would alter the feed' },
  { file: 'lib/calendar/ics.ts', contains: 'X-WR-CALNAME', why: 'feed name users have subscribed to' },
  { file: 'components/settings/CalendarCard.tsx', contains: 'Runmate Training', why: 'refers to the subscribed feed name' },
]

function walk(path: string, out: string[]) {
  const st = statSync(path)
  if (st.isDirectory()) {
    for (const name of readdirSync(path)) walk(join(path, name), out)
  } else if (EXTENSIONS.test(path)) out.push(path)
}

describe('product name', () => {
  it('is never written RunMate, Runmate or RUNMATE', () => {
    const files: string[] = []
    for (const dir of ['app', 'components', 'lib']) walk(join(ROOT, dir), files)
    files.push(join(ROOT, 'README.md'))
    const found: string[] = []
    for (const f of files) {
      const rel = relative(ROOT, f).replace(/\\/g, '/')
      readFileSync(f, 'utf8').split(/\r?\n/).forEach((line, i) => {
        if (!BAD.test(line)) return
        if (ALLOWED.some((a) => a.file === rel && line.includes(a.contains))) return
        found.push(`${rel}:${i + 1}: ${line.trim().slice(0, 100)}`)
      })
    }
    expect(found).toEqual([])
  })
})
