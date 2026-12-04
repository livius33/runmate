// runmate's Astryx theme (18-01): Astryx's neutral theme (ink as accent, like runmate's primary buttons) plus the
// brand colours. Build after every change: `npx astryx theme build lib/ui/theme/runmate.ts` (writes runmate.css/.js
// next to this file; both are committed and loaded in app/layout.tsx).
import { defineTheme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral'

export const runmateTheme = defineTheme({
  name: 'runmate',
  extends: neutralTheme,
  // Inter from next/font (app/layout.tsx puts its variable on <html>) instead of neutral's Figtree; scale as neutral.
  // `typography` replaces the base config whole, so every role is listed.
  typography: {
    scale: { base: 14, ratio: 1.2 },
    body: { family: 'var(--font-inter)', fallbacks: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif' },
    heading: { family: 'var(--font-inter)', fallbacks: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif', weights: { 3: 'bold', 4: 'bold' } },
    code: { family: 'ui-monospace', fallbacks: '"SF Mono", Monaco, Consolas, "Liberation Mono", "Courier New", monospace' },
  },
  // Red on the selected nav item, like the app before Astryx (palette tokens, so dark mode follows).
  components: {
    'side-nav': { base: { backgroundColor: 'var(--color-background-surface)' } },
    'side-nav-item': {
      selected: { backgroundColor: 'var(--color-background-red)', color: 'var(--color-text-red)', fontWeight: '500' },
    },
  },
})
