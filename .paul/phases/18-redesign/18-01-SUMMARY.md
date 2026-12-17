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

## Step 1b: token bridge and theme preview (Livius: "mache 1 & 2")

- `tailwind.config.ts`: every colour and radius reads an Astryx token (`ax()` with color-mix for opacity); 14 files
  with `hsl(var(--…))` moved to the tokens; the HSL sets in `globals.css` are gone. Body font = theme font.
- runmate theme pins the brand red `#E5484D` and teal (light/dark tuples).
- Marketing pages follow the system's dark mode through Astryx (`mode="system"`), the app stays light.
- Theme preview (temporary): `NEXT_PUBLIC_THEME_PREVIEW=1` shows a picker (runmate + 7 Astryx themes, light/dark),
  also as `?theme=matcha&mode=dark`. Theme packages are devDependencies; both go once Livius has chosen.
- Checks: tsc, vitest (1463, landing test rewritten for the new dark mechanism).

## Step 1c: layout drafts (Livius: stone or neutral; "die ganzen Cards gehen am Ziel der Webapp vorbei")

- `/demo/entwurf/heute | woche | agenda` (only with the preview flag): the Plan page's data (usePlanModel, read-only)
  in three layouts without the card stack, on Astryx components (List, Table, MetadataList, StatusDot, Grid):
  - heute: one large answer for today (+ next session on rest days), week list and readiness as two quiet columns
  - woche: the week as a table is the page, today's row carries the advice; reasons and readiness below
  - agenda: one column, day by day, today opened inline; phone-first
- Next: Livius picks theme (stone/neutral) and layout; then the real Plan page gets it, with edits, and the drafts go.

## Schritt 1d: Vorlagen (2026-12-06)

- Eigene Entwürfe verworfen („sieht super scheiße aus“). Stattdessen 8 Astryx-Seitenvorlagen unverändert unter `/vorlagen` (nur mit `NEXT_PUBLIC_THEME_PREVIEW=1`).
- Die drei Vorlagen, die zur Plan-Seite passen, mit Demo-Daten nachgebaut: `/demo/plan-vorlage/{summary,status,monitor}` (`components/entwurf/PlanTemplates.tsx`).
- Offen: Der Nutzer wählt eine. Danach wird die echte Plan-Seite darauf umgebaut, und Vorlagen, Shim und Vorschau-Themes werden entfernt.

## Schritt 2: Plan-Seite neu (2026-12-06)

- Nach drei Designrunden mit dem Nutzer: „Neu“ v2 als echte Plan-Seite. Bausteine in `components/plan/PlanOverview.tsx`, Daten aus `lib/plan/view.ts` (rein, getestet).
- Aufbau: Kopf mit Block-Zeitleiste → Heute (helle Karte, Streifen in der Farbe der Einheit) und Renn-Countdown → Woche als Tagesleiste (Bearbeiten öffnet den bisherigen Wocheneditor) → Form + Rennbereitschaft → Detailkarten.
- Aus der Recherche (`18-research-nutzer.md`) umgesetzt: Heute-Aktionen „Locker statt Tempo“ / „Kürzer (−25 %)“ und „Verschieben“ (dieselben Funktionen wie der Wocheneditor). Die Prognose wird als Spanne gezeigt.
- Farbrollen: Rot nur für heute/jetzt und die Marke, Qualität violett, Longrun blau, locker türkis (Tailwind `quality`, `long`). Schrift Geist app-weit (`--font-sans`).
- Entfernt: PlanHeader, TodayCard, VolumeCard sowie alle Vorschau-Teile (Vorlagen, Entwürfe, Theme-Umschalter, Shim, sechs Vorschau-Themes, heroicons).
- Offen für später: Pausen-Assistent mit Grund, stabile Woche mit Änderungsprotokoll, Long-Run-Treppe (siehe Recherche).

## Schritt 3: Läufe (2026-12-17)

- Liste `/running/activities`: Kopf wie auf der Plan-Seite (Zahl der Läufe, km, dazu diese Woche, Ø der vier Wochen davor, längster Lauf der letzten fünf Wochen). Nach Datum sortiert ist die Liste ein Trainingstagebuch: Gruppen pro Woche mit Wochen-km. Ein Farbstreifen pro Lauf zeigt den Typ. Auf dem Handy Zeilen in einer Karte statt einer Karte pro Lauf.
- Detail `/running/activities/[id]`: Laufkarte wie „Heute“ (Streifen in Typfarbe, Typ, Plan-Status, vier große Zahlen, Rest als Fakten, geplante Einheit als Fußzeile). Danach Fazit und „Wie war's?“ nebeneinander, dann Diagramme in Karten.
- Gemeinsame Teile in `components/ui/surface.tsx` (CARD, BTN, chip, Section, Pill, RUN_KIND). `RunTypeTag` folgt den Farbrollen: Qualität violett, Longrun blau, locker türkis. Rot nur noch für heute und die Marke (auch in Analyse sichtbar).
- `Fazit` und `Rennanalyse` nutzen Section und Theme-Tokens statt `amber`/`brand`. Das feste „HFmax 200“ im Herzfrequenz-Untertitel ist entfernt.
- Links in Liste und Detail laufen über `useAppHref`, damit sie auch in der Demo stimmen.
- Checks: tsc grün; vitest 1503/1504 unter PowerShell. Der eine Fehler (`live-blocks.test.ts`) braucht `grep` und läuft unter Bash grün. Nicht im Browser geprüft: Lokal fehlt eine Datenbank.
