'use client'

// Astryx (18-01): the runmate theme and Next's Link for every Astryx link. Wraps the whole app (app/layout.tsx); the
// theme's CSS is loaded there, so the built theme injects nothing at runtime. Light only, like the app today.
import Link from 'next/link'
import { Theme } from '@astryxdesign/core/theme'
import { LinkProvider } from '@astryxdesign/core/Link'
import { runmateTheme } from '@/lib/ui/theme/runmate.js'

export function AstryxRoot({ children }: { children: React.ReactNode }) {
  return (
    <Theme theme={runmateTheme} mode="light">
      <LinkProvider component={Link}>{children}</LinkProvider>
    </Theme>
  )
}
