'use client'

// Astryx (18-01): the runmate theme and Next's Link for every Astryx link. Wraps the whole app (app/layout.tsx); the
// theme's CSS is loaded there, so the built theme injects nothing at runtime. The app is light for now; the marketing
// pages follow the system (they had a dark set before Astryx).
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Theme } from '@astryxdesign/core/theme'
import { LinkProvider } from '@astryxdesign/core/Link'
import { runmateTheme } from '@/lib/ui/theme/runmate.js'

const MARKETING = /^\/(en|preise|methoden(\/.*)?|warteliste)?$/

export function AstryxRoot({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? '/'
  return (
    <Theme theme={runmateTheme} mode={MARKETING.test(path) ? 'system' : 'light'}>
      <LinkProvider component={Link}>{children}</LinkProvider>
    </Theme>
  )
}
