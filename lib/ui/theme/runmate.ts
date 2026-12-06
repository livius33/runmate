// runmate's Astryx theme (18-01): Astryx's neutral theme (ink as accent, like runmate's primary buttons) plus the
// brand colours. Build after every change: `npx astryx theme build lib/ui/theme/runmate.ts` (writes runmate.css/.js
// next to this file; both are committed and loaded in app/layout.tsx).
import { defineTheme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral'

export const runmateTheme = defineTheme({
  name: 'runmate',
  extends: neutralTheme,
  // runmate's brand red (#E5484D, also the PWA status bar) and teal, as they were before Astryx; [light, dark].
  // Tailwind's `brand`/`teal` read these (tailwind.config.ts).
  tokens: {
    '--color-icon-red': ['#E5484D', '#EC5D62'],
    '--color-background-red': ['#FDEBEC', '#3B1F21'],
    '--color-icon-purple': ['#7C5CFA', '#A48CFF'], '--color-background-purple': ['#F0ECFF', '#2A2346'],
    '--color-icon-blue': ['#2F6FE4', '#6EA2FF'], '--color-background-blue': ['#E8F0FE', '#17253F'],
    '--color-icon-teal': ['#1A9E92', '#24B0A2'],
    '--color-background-teal': ['#E4F6F3', '#163A36'],
  },
  // Inter from next/font (app/layout.tsx puts its variable on <html>) instead of neutral's Figtree; scale as neutral.
  // `typography` replaces the base config whole, so every role is listed.
  typography: {
    scale: { base: 14, ratio: 1.2 },
    body: { family: 'var(--font-sans)', fallbacks: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif' },
    heading: { family: 'var(--font-sans)', fallbacks: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif', weights: { 3: 'bold', 4: 'bold' } },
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
