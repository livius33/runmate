// Every route that renders Clerk UI components or hooks needs a ClerkProvider in a layout above it
// (a missing one is a 500 "useSession can only be used within the <ClerkProvider />" in production).
import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'

const APP = join(__dirname, '..', '..', 'app')
const CLIENT_CLERK = /from ['"]@clerk\/nextjs['"]/ // the server entry (@clerk/nextjs/server) needs no provider

function pages(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return pages(p)
    return /^page\.tsx$/.test(e.name) ? [p] : []
  })
}

function providerAbove(file: string): boolean {
  for (let d = dirname(file); d.startsWith(APP); d = dirname(d)) {
    const layout = join(d, 'layout.tsx')
    if (existsSync(layout) && /<ClerkProvider/.test(readFileSync(layout, 'utf8'))) return true
  }
  return false
}

describe('ClerkProvider coverage', () => {
  it('every page importing Clerk components has a ClerkProvider layout above it', () => {
    const bad = pages(APP)
      .filter((f) => CLIENT_CLERK.test(readFileSync(f, 'utf8')))
      .filter((f) => !providerAbove(f))
      .map((f) => relative(APP, f))
    expect(bad).toEqual([])
  })
  it('covers sign-in and sign-up', () => {
    expect(providerAbove(join(APP, 'sign-up', '[[...sign-up]]', 'page.tsx'))).toBe(true)
    expect(providerAbove(join(APP, 'sign-in', '[[...sign-in]]', 'page.tsx'))).toBe(true)
  })

  // The session token lives for a minute and only ClerkProvider renews it: the onboarding's profile form takes longer to
  // fill in, and saving it then failed with "Speichern fehlgeschlagen".
  it('every layout that establishes the signed-in user renders a ClerkProvider', () => {
    const layouts = (readdirSync(APP, { recursive: true }) as string[]).filter((f) => /(^|[\\/])layout\.tsx$/.test(f))
      .filter((f) => /getUserId\(\)/.test(readFileSync(join(APP, f), 'utf8')))
    expect(layouts.length).toBeGreaterThanOrEqual(2)          // dashboard and onboarding
    expect(layouts.filter((f) => !/<ClerkProvider>/.test(readFileSync(join(APP, f), 'utf8')))).toEqual([])
  })
})
