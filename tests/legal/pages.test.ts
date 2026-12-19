// AC-9 (Phase 4): the legal pages render without a session or Clerk, carry the review banner and visible
// placeholders, and are public in the middleware.
import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { REVIEW_NOTE } from '@/components/legal/Template'
import { DISCLAIMER_TEXT } from '@/components/legal/Disclaimer'

const ROOT = join(__dirname, '..', '..')

const pages = {
  impressum: (await import('@/app/(legal)/impressum/page')).default,
  datenschutz: (await import('@/app/(legal)/datenschutz/page')).default,
  agb: (await import('@/app/(legal)/agb/page')).default,
}

describe('Rechtstexte', () => {
  for (const [name, Page] of Object.entries(pages)) {
    it(`${name}: Prüfhinweis und Platzhalter statt erfundener Angaben`, () => {
      const html = renderToStaticMarkup(createElement(Page))
      expect(html).toContain(REVIEW_NOTE)
      expect(html).toContain('[PLATZHALTER: ')
      expect(html).not.toMatch(/liviusdegraaf|Livius|Hamburg/i)
    })
  }

  it('Angaben des Betreibers kommen aus der Umgebung, Fehlendes bleibt Platzhalter', () => {
    const set = { LEGAL_NAME: 'Muster GmbH', LEGAL_STREET: 'Musterweg 1', LEGAL_CITY: '12345 Musterstadt', LEGAL_EMAIL: 'kontakt@example.com' }
    const html = (p: keyof typeof pages) => renderToStaticMarkup(createElement(pages[p]))
    try {
      Object.assign(process.env, set)
      expect(html('impressum')).toContain('Muster GmbH<br/>Musterweg 1<br/>12345 Musterstadt')
      expect(html('impressum')).toContain('[PLATZHALTER: zweiter schneller Kontaktweg')
      expect(html('datenschutz')).toContain('Muster GmbH, Musterweg 1, 12345 Musterstadt, E-Mail: kontakt@example.com')
      expect(html('agb')).toContain('9 € pro Monat oder 79 € pro Jahr')
      expect(html('agb')).toContain(REVIEW_NOTE)
      process.env.LEGAL_REVIEWED = '1'
      expect(html('agb')).not.toContain(REVIEW_NOTE)
      delete process.env.LEGAL_STREET                                  // half an address is none
      expect(html('datenschutz')).toContain('Muster GmbH, <mark')
    } finally {
      for (const k of [...Object.keys(set), 'LEGAL_REVIEWED']) delete process.env[k]
    }
  })

  it('alle Angaben gesetzt: Impressum ohne Platzhalter, im Datenschutz fehlt nur noch Vercel', () => {
    const set = { LEGAL_NAME: 'Muster', LEGAL_STREET: 'Musterweg 1', LEGAL_CITY: '12345 Musterstadt', LEGAL_EMAIL: 'kontakt@example.com',
      LEGAL_PHONE: '+49 30 000000', LEGAL_AUTHORITY: 'Musterbehörde', LEGAL_SOURCE_URL: 'https://example.com/repo' }
    const html = (p: keyof typeof pages) => renderToStaticMarkup(createElement(pages[p]))
    try {
      Object.assign(process.env, set)
      expect(html('impressum')).not.toContain('PLATZHALTER')
      expect(html('impressum')).not.toMatch(/Umsatzsteuer|Registereintrag/)
      expect(html('datenschutz').match(/PLATZHALTER: [^\]]*/g)).toEqual([expect.stringContaining('Vercel-Protokolle'), expect.stringContaining('AVV abgeschlossen')])
      process.env.LEGAL_VAT = 'DE000000000'
      process.env.LEGAL_REGISTER = 'Amtsgericht Musterstadt, HRB 1'
      expect(html('impressum')).toContain('<h2>Umsatzsteuer</h2><p>DE000000000</p>')
      expect(html('impressum')).toContain('<h2>Registereintrag</h2><p>Amtsgericht Musterstadt, HRB 1</p>')
    } finally {
      for (const k of [...Object.keys(set), 'LEGAL_VAT', 'LEGAL_REGISTER']) delete process.env[k]
    }
  })

  it('Paddle steht nur mit Abrechnung in Impressum und Datenschutz', () => {
    const html = () => (['impressum', 'datenschutz'] as const).map((p) => renderToStaticMarkup(createElement(pages[p])))
    for (const h of html()) expect(h).not.toMatch(/Paddle|Abonnement|laufendes Abo/)
    process.env.BILLING_ENABLED = '1'
    try { for (const h of html()) expect(h).toContain('Paddle') } finally { delete process.env.BILLING_ENABLED }
  })

  it('Datenschutz nennt die Auftragsverarbeiter, Art. 9 und die Rechte', () => {
    const html = renderToStaticMarkup(createElement(pages.datenschutz))
    for (const s of ['Vercel', 'Neon', 'Frankfurt', 'Clerk', 'Garmin', 'Art. 9', 'Art. 20', 'Art. 77', 'widerrufen']) expect(html).toContain(s)
  })

  it('AGB: Testphase, Widerrufsbelehrung mit Muster-Formular, Kündigungsbutton, kein Medizinprodukt', () => {
    const html = renderToStaticMarkup(createElement(pages.agb))
    for (const s of ['30 Tagen', 'Widerrufsrecht', 'Muster-Widerrufsformular', 'Verträge hier kündigen', 'vierzehn Tage', DISCLAIMER_TEXT.slice(0, 60)]) expect(html).toContain(s)
  })

  // AC-7 (Phase 9): Plus is the only paid plan; the trial and a cancelled subscription fall back to free use.
  it('AGB und Kündigungsseite: nur Plus kostet etwas, danach geht es kostenlos weiter', async () => {
    const agb = renderToStaticMarkup(createElement(pages.agb))
    for (const s of ['<b>Kostenlos:</b>', '<b>Plus (Abo):</b>', 'einzige kostenpflichtige Tarif ist Plus', 'Das Plus-Abo kommt zustande', 'kostenlos weiter']) expect(agb).toContain(s)
    expect(agb).not.toMatch(/Basic/)

    process.env.BILLING_ENABLED = '1'
    try {
      const Kuendigen = (await import('@/app/(legal)/kuendigen/page')).default
      const html = renderToStaticMarkup(await Kuendigen())
      for (const s of ['Abo von runmate Plus', 'läuft dein Konto kostenlos weiter', 'Export und Löschen gehen jederzeit']) expect(html).toContain(s)
      expect(html).not.toMatch(/Basic|abgelaufen/)
    } finally {
      delete process.env.BILLING_ENABLED
    }
  })

  it('öffentlich: Middleware lässt die Seiten, die Kündigung und die Webhooks ohne Anmeldung durch', () => {
    const mw = readFileSync(join(ROOT, 'middleware.ts'), 'utf8')
    for (const p of ['/impressum', '/datenschutz', '/agb', '/kuendigen', '/api/billing/webhook', '/api/billing/cancel-request', '/api/webhooks/(.*)']) expect(mw).toContain(`'${p}'`)
  })

  it('kein Clerk auf den öffentlichen Seiten: ClerkProvider nur im Dashboard- und Anmelde-Layout', () => {
    const src = (p: string) => readFileSync(join(ROOT, p), 'utf8')
    expect(src('app/layout.tsx')).not.toMatch(/import .*ClerkProvider/)
    expect(src('app/(legal)/layout.tsx')).not.toMatch(/@clerk/)
    expect(src('app/(dashboard)/layout.tsx')).toMatch(/<ClerkProvider>/)
    expect(src('app/sign-in/layout.tsx')).toMatch(/<ClerkProvider>/)
  })
})
