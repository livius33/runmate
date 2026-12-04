---
phase: 18-operations
plan: 01
type: Summary
about: "runmate"
---

# 18-01 Redesign with Astryx: step 1 (foundation and shell)

- `@astryxdesign/core` 0.7.18, `theme-neutral`, `@stylexjs/stylex` 0.19, CLI 0.7.18 (dev, exact).
- `npx astryx init` added the Astryx guide to `CLAUDE.md` and wrote `AGENTS.md` (GEMINI.md removed).
- Theme `lib/ui/theme/runmate.ts` → built `runmate.css/.js` (Inter, red selected nav item through palette tokens).
- `components/ui/AstryxRoot.tsx` (Theme, light mode; LinkProvider with next/link) wraps the app in `app/layout.tsx`.
- Tailwind preflight moved into the `reset` cascade layer; pages unchanged (screenshot /demo/plan before/after).
- Desktop sidebar is Astryx `SideNav`.
- Checks: tsc, vitest (141 files, 1463 tests), `astryx doctor` (0 failures). Open: checkpoint with Livius (AC-4).
- `app/not-found.tsx` (Astryx EmptyState): Next's default 404 was unreadable in dark mode under the light theme.
