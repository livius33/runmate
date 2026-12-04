'use client'

// Theme preview (18-01, temporary): every Astryx theme next to runmate's, switchable from a small picker, so Livius can
// choose a look on his own pages. Loaded only with NEXT_PUBLIC_THEME_PREVIEW=1 (components/ui/AstryxRoot.tsx); remove
// together with the devDependencies @astryxdesign/theme-* once a theme is chosen.
import { Selector } from '@astryxdesign/core/Selector'
import { neutralTheme } from '@astryxdesign/theme-neutral'
import { butterTheme } from '@astryxdesign/theme-butter'
import { chocolateTheme } from '@astryxdesign/theme-chocolate'
import { matchaTheme } from '@astryxdesign/theme-matcha'
import { stoneTheme } from '@astryxdesign/theme-stone'
import { gothicTheme } from '@astryxdesign/theme-gothic'
import { y2kTheme } from '@astryxdesign/theme-y2k'
import '@astryxdesign/theme-neutral/fonts.css'
import '@astryxdesign/theme-butter/fonts.css'
import '@astryxdesign/theme-chocolate/fonts.css'
import '@astryxdesign/theme-matcha/fonts.css'
import '@astryxdesign/theme-stone/fonts.css'
import '@astryxdesign/theme-gothic/fonts.css'
import '@astryxdesign/theme-y2k/fonts.css'

// Source themes: Theme injects their CSS at runtime (no build step for a preview).
export const PREVIEW_THEMES = {
  neutral: neutralTheme, butter: butterTheme, chocolate: chocolateTheme, matcha: matchaTheme,
  stone: stoneTheme, gothic: gothicTheme, y2k: y2kTheme,
} as const

export type PreviewSlug = 'runmate' | keyof typeof PREVIEW_THEMES

const OPTIONS = [
  { value: 'runmate', label: 'runmate (aktuell)' },
  ...Object.keys(PREVIEW_THEMES).map((k) => ({ value: k, label: k })),
]

export function ThemePicker({ value, onChange, dark, onDark }: {
  value: PreviewSlug; onChange: (v: PreviewSlug) => void; dark: boolean; onDark: (v: boolean) => void
}) {
  return (
    <aside aria-label="Theme-Vorschau" className="fixed bottom-20 right-4 z-[2000] flex w-56 flex-col gap-2 rounded-lg border bg-card p-3 shadow-lg md:bottom-4">
      <Selector label="Theme" options={OPTIONS} value={value} onChange={(v) => v && onChange(v as PreviewSlug)} />
      <Selector label="Modus" options={[{ value: 'light', label: 'Hell' }, { value: 'dark', label: 'Dunkel' }]}
        value={dark ? 'dark' : 'light'} onChange={(v) => onDark(v === 'dark')} />
    </aside>
  )
}
