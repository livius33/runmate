// AC-2/3/4/9/10 (Phase 6): the landing page renders every section with honest copy, without Clerk or React Query, is
// static, and its routes are public.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { de } from '@/lib/i18n/de'
import { en } from '@/lib/i18n/en'
import { Landing } from '@/app/(marketing)/_components/Landing'
import { DISCLAIMER_TEXT } from '@/components/legal/Disclaimer'

const ROOT = join(__dirname, '..', '..')
const src = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const files = (dir: string): string[] => readdirSync(join(ROOT, dir)).flatMap((f) => {
  const p = join(dir, f)
  return statSync(join(ROOT, p)).isDirectory() ? files(p) : [p]
})
const render = (t = de) => renderToStaticMarkup(createElement(Landing, { t }))
const text = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;')

afterEach(() => vi.unstubAllEnvs())

describe('Landing page', () => {
  it('alle Abschnitte des Plans, auf Deutsch', () => {
    const html = render()
    for (const s of [de.hero.line1, de.hero.line2, de.open.title, de.how.title, de.methods.title, de.engine.title, de.insights.title, de.race.title, de.pricing.title, de.faq.title, de.final.title]) expect(html).toContain(text(s))
    for (const id of ['id="methoden"', 'id="anpassung"', 'id="preise"', 'id="faq"']) expect(html).toContain(id)
    expect(html).toContain(text(DISCLAIMER_TEXT))
    expect(html).toContain('Beispieldaten')
    for (const p of ['/impressum', '/datenschutz', '/agb', '/kuendigen']) expect(html).toContain(`href="${p}"`)
  })

  it('englisch: eigenes Wörterbuch, Sprachwechsel zurück', () => {
    const html = render(en)
    expect(html).toContain(text(en.hero.line1))
    expect(html).toContain(text(en.faq.items[1].a))
    expect(html).toMatch(/<a[^>]*hreflang="de"[^>]*href="\/"|<a[^>]*href="\/"[^>]*hreflang="de"/i)
    expect(src('app/(marketing)/en/page.tsx')).toContain('lang="en"')
  })

  it('JSON-LD SoftwareApplication: Selbst hosten, Free und Plus (Monat, Jahr) in EUR', () => {
    const json = render().match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]
    const data = JSON.parse(json)
    expect(data['@type']).toBe('SoftwareApplication')
    expect(data.offers.map((o: { price: string; priceCurrency: string }) => `${o.price} ${o.priceCurrency}`)).toEqual(['0 EUR', '0 EUR', '9 EUR', '79 EUR'])
    expect(data.offers.map((o: { name: string }) => o.name).slice(1)).toEqual(['runmate Free', 'runmate Plus', 'runmate Plus'])
  })

  it('geschlossen: kein Formular, kein Link zur Anmeldung, kein Versprechen einer Mail', () => {
    for (const [t, html] of [[de, render()], [en, render(en)]] as const) {
      expect(html).toContain(text(t.cta.closedNote))
      expect(html).not.toMatch(/<form|type="email"|href="\/sign-up"|warteliste|waitlist/i)
    }
  })

  it('SIGN_UP_OPEN: kostenlos starten, alles frei, keine Testphase', () => {
    vi.stubEnv('SIGN_UP_OPEN', '1')
    const html = render()
    expect(html).toContain('href="/sign-up"')
    for (const s of [de.cta.free, de.cta.freeNote, de.pricing.openNow]) expect(html).toContain(text(s))
    for (const s of [de.cta.trial, de.pricing.trial]) expect(html).not.toContain(text(s))
  })

  it('SIGN_UP_OPEN mit ALLOWED_EMAILS: bleibt geschlossen (Fremde kämen nicht hinein)', () => {
    vi.stubEnv('SIGN_UP_OPEN', '1')
    vi.stubEnv('ALLOWED_EMAILS', 'a@example.com')
    expect(render()).not.toContain('href="/sign-up"')
  })

  it('BILLING_ENABLED: 30 Tage testen', () => {
    vi.stubEnv('BILLING_ENABLED', '1')
    const html = render()
    expect(html).toContain('href="/sign-up"')
    for (const s of [de.cta.trial, de.pricing.trial]) expect(html).toContain(text(s))
  })

  it('keine GitHub-Links und keine Sterne, solange kein Repo gesetzt ist; mit Repo der Link', () => {
    expect(render()).not.toMatch(/github\.com|★/)
    vi.stubEnv('NEXT_PUBLIC_REPO_URL', 'https://github.com/example/runmate')
    expect(render()).toContain('href="https://github.com/example/runmate"')
  })

  it('Analytics nur mit NEXT_PUBLIC_VERCEL_ANALYTICS, cookielos über das Vercel-Skript', () => {
    expect(render()).not.toContain('/_vercel/insights/script.js')
    vi.stubEnv('NEXT_PUBLIC_VERCEL_ANALYTICS', '1')
    vi.stubEnv('SIGN_UP_OPEN', '1')
    const html = render()
    expect(html).toContain('/_vercel/insights/script.js')
    expect(html).toContain('data-track="cta_free"')
  })

  it('Marketing-Code lädt weder Clerk noch React Query und ist statisch', () => {
    for (const f of files('app/(marketing)')) {
      const s = src(f)
      expect(s, f).not.toMatch(/@clerk|@tanstack|'use client'/)
      if (f.endsWith('page.tsx') || f.endsWith('opengraph-image.tsx')) expect(s, f).toContain("dynamic = 'force-static'")
    }
    expect(src('app/layout.tsx')).not.toMatch(/Providers|@tanstack/)
    expect(src('app/(dashboard)/layout.tsx')).toContain('<Providers>')
  })

  it('öffentlich in der Middleware; angemeldet geht / zu /plan', () => {
    const mw = src('middleware.ts')
    for (const p of ['/', '/en(.*)', '/preise', '/methoden(.*)', '/sitemap.xml', '/robots.txt', '/opengraph-image(.*)', '/demo(.*)', '/sign-up(.*)']) expect(mw).toContain(`'${p}'`)
    expect(mw).toMatch(/pathname === '\/'[\s\S]{0,200}new URL\('\/plan'/)
  })

  it('Dashboard-Startseite unter /plan; Navigation, Manifest und Service Worker zeigen dorthin', () => {
    expect(() => statSync(join(ROOT, 'app/(dashboard)/page.tsx'))).toThrow()
    expect(statSync(join(ROOT, 'app/(dashboard)/plan/page.tsx')).isFile()).toBe(true)
    expect(src('components/AppHeader.tsx')).not.toMatch(/href: '\/'[,\s]/)
    expect(src('app/manifest.ts')).toContain("start_url: '/plan'")
    expect(src('public/sw.js')).not.toMatch(/c\.add\('\/'\)|fromCache\(request, '\/'\)/)
  })

  it('Dunkel nur auf den Marketing-Seiten (Astryx-Modus system), die App bleibt hell (18-01)', () => {
    const root = src('components/ui/AstryxRoot.tsx')
    expect(root).toMatch(/MARKETING\.test\(path\) \? 'system' : 'light'/)
    expect(src('app/layout.tsx')).toContain('data-theme="light"')
    // Colours come from the theme, which carries a light and a dark value per token
    expect(src('tailwind.config.ts')).toContain("background: ax('--color-background-body')")
    expect(src('app/globals.css')).not.toMatch(/--background: \d/)
    expect(src('app/(marketing)/layout.tsx')).toContain('theme-auto')
  })
})

// On a phone the method picker scrolls inside its own row. Without these two classes it made the whole page 1290 px wide:
// a fieldset never shrinks below its content, and the hidden radios were placed relative to the page.
it('Methodenauswahl macht die Seite am Handy nicht breiter', () => {
  const src = readFileSync(join(__dirname, '..', '..', 'app', '(marketing)', '_components', 'sections.tsx'), 'utf8')
  const picker = src.slice(src.indexOf('mk-methods'), src.indexOf('{methods.map((m, i)'))
  expect(picker).toContain('<fieldset className="min-w-0">')
  expect(picker).toMatch(/className="relative [^"]*overflow-x-auto/)
})
