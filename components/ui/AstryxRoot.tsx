'use client'

// Astryx (18-01): the runmate theme and Next's Link for every Astryx link. Wraps the whole app (app/layout.tsx); the
// theme's CSS is loaded there, so the built theme injects nothing at runtime. The app is light for now; the marketing
// pages follow the system (they had a dark set before Astryx). With NEXT_PUBLIC_THEME_PREVIEW=1 a picker switches to
// any Astryx theme (components/ui/ThemePreview.tsx, local only).
import { useEffect, useState, type ComponentType } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Theme } from '@astryxdesign/core/theme'
import { LinkProvider } from '@astryxdesign/core/Link'
import { runmateTheme } from '@/lib/ui/theme/runmate.js'

const MARKETING = /^\/(en|preise|methoden(\/.*)?|warteliste)?$/
const PREVIEW = process.env.NEXT_PUBLIC_THEME_PREVIEW === '1'
const KEY = 'runmate.themePreview'

type PreviewModule = typeof import('./ThemePreview')

export function AstryxRoot({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? '/'
  const [mod, setMod] = useState<PreviewModule | null>(null)
  const [slug, setSlug] = useState<string>('runmate')
  const [dark, setDark] = useState(false)

  useEffect(() => {
    if (!PREVIEW) return
    import('./ThemePreview').then(setMod)
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}')
      if (saved.slug) setSlug(saved.slug)
      if (saved.dark) setDark(true)
    } catch { /* ignore a broken entry */ }
    const q = new URLSearchParams(window.location.search) // ?theme=butter&mode=dark, for links and screenshots
    if (q.get('theme')) setSlug(q.get('theme')!)
    if (q.get('mode')) setDark(q.get('mode') === 'dark')
  }, [])
  useEffect(() => {
    if (PREVIEW) localStorage.setItem(KEY, JSON.stringify({ slug, dark }))
  }, [slug, dark])

  const preview = mod && slug !== 'runmate' ? mod.PREVIEW_THEMES[slug as keyof PreviewModule['PREVIEW_THEMES']] : null
  const mode = PREVIEW ? (dark ? 'dark' : 'light') : MARKETING.test(path) ? 'system' : 'light'
  const Picker = mod?.ThemePicker as ComponentType<Parameters<PreviewModule['ThemePicker']>[0]> | undefined

  return (
    <Theme theme={preview ?? runmateTheme} mode={mode}>
      <LinkProvider component={Link}>
        {children}
        {Picker && <Picker value={slug as never} onChange={setSlug} dark={dark} onDark={setDark} />}
      </LinkProvider>
    </Theme>
  )
}
