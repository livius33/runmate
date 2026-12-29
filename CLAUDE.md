# runmate — notes for AI coding agents

**Name:** The product is always written `runmate` — lowercase, one word, also at the start of a sentence and in titles. Never RunMate/Runmate/RUNMATE (enforced by `tests/naming.test.ts`).

Adaptive running-plan app: activity data in (Garmin login, Polar, Apple Health, file import — all behind one adapter), a training plan generated from methodology templates and adapted
by a rule engine out. UI is German; code, comments and docs are English.

- **Stack:** Next.js 15 App Router, TypeScript, Tailwind CSS, Drizzle ORM, Neon Postgres, Clerk auth, Vercel hosting.
- **Licence:** AGPL-3.0. Never add code you cannot license under it.

## Key directories

```
app/onboarding/, app/demo/ — first-run flow (Phase 5); read-only demo pages + /demo/api dispatcher (DEMO_MODE=1)
app/(dashboard)/         — pages: /plan (Plan; signed-in visits to / land here), /plan/neu, /plan/anpassen, /running (Analyse), /running/activities, /season, /race, /settings
app/(marketing)/         — public static landing (Phase 6): / (de), /en, /preise, /methoden/[id], /warteliste; no Clerk, no React Query
app/(legal)/             — public pages without Clerk: /impressum, /datenschutz, /agb, /kuendigen (§312k BGB)
app/api/                 — API routes (sources/*, import, running/*, season, calendar + health token routes, cron)
components/              — runs/, analyse/, plan/, settings/
lib/db/                  — Neon connection (lazy), Drizzle schema, owned.ts (own/mine), settings.ts (per-user key/value)
lib/scope.ts, lib/server/scope.ts — per-request user scope (user id, profile, live blocks); withUser/runAsUser
lib/profile.ts           — the runner's profile (HFmax, rest, LTHR, zone model, PB, weight, time zone) + defaults
lib/billing/              — entitlements (pure), access (server checks), Paddle (fetch + webhook signature), webhook, cancel
lib/legal/, lib/account/  — Art. 9 consent + intake gate; export / deletion over every user table, Svix verification
lib/sources/              — data sources: types.ts (ActivitySource contract), registry.ts, ingest.ts (the only writer of
                           source activities; dedupe.ts), sync.ts; garmin-login/ (unofficial, per user, encrypted),
                           garmin-api.ts (placeholder), polar/ (AccessLink OAuth, only with POLAR_CLIENT_ID/SECRET),
                           oauth.ts (redirect URI + state cookie for /api/sources/[id]/authorize|callback), apple-health.ts,
                           file/ (FIT/GPX/TCX/ZIP parsers, browser batching)
lib/wellness/            — nights (sleep, HRV, resting HR): store.ts (wellness_days + Apple sleep fallback), sync.ts
                           (the wellness step of a pull source's sync, via ActivitySource.fetchNight)
lib/vendor/garmin-connect/ — fork of the unmaintained garmin-connect 1.6.2 (MIT, own LICENSE; never logs tokens)
lib/analytics/           — hr.ts (the one HR model, from the profile), run-metrics, load (TRIMP, CTL/ATL/TSB, ACWR), progress
lib/plan/                — blocks registry, generator/, methodology/, engine, effective (edits), pause, events, race week/day
lib/plan/plan-files.ts   — hand-written plan files that are always registered (empty by default)
lib/insights/, lib/feedback/ — card texts and feedback rules (pure)
methodologies/           — templates (Markdown + YAML); research/ = the evidence behind the rules
examples/porto-2026/     — example hand-written block + its template (used by the tests)
tests/                   — Vitest, pure logic only; tests/setup.ts registers the example block
drizzle/                 — generated SQL migrations (drizzle-kit); 0000_baseline.sql = the whole schema
scripts/                 — backfill-run-metrics.mts, check-methodologies.mts, simulate-plan.mts, snapshot-plan.mts
```

## Rules

- Use `pgTable` (Postgres). After schema changes: `npm run db:generate -- --name <change>`, review and commit the SQL in
  `drizzle/`, then `npm run db:migrate`.
- Multi-user: every table has `user_id`; every query filters with `own(table, …)` / inserts with `mine({...})`
  (`lib/db/owned.ts`). A query that must span users carries a `// cross-user: <why>` comment on the line before it.
  `tests/db/scoping.test.ts` enforces this.
- Every user API route is wrapped in `withUser` (lib/server/scope.ts); public routes (cron, secret links) resolve the
  user and use `runAsUser`. Never keep per-user state in module variables: put it in the scope (`currentScope()`).
- Never hard-code HR values or the time zone: `hrZones()`, `hrMax()`, `raceHr()` (lib/analytics/hr.ts), `athlete()`
  (lib/athlete.ts) and `todayLocal()` (lib/dates.ts) follow the current user's profile. Call them inside functions,
  never at module level.
- Secrets (Garmin login/session) are encrypted with `ENCRYPTION_KEY` (lib/crypto.ts), never logged, never returned.
  Source errors reach users and logs only as `SourceError` (code + German message), never as library output.
- Data sources: implement `ActivitySource` (lib/sources/types.ts) and register it; store activities only through
  lib/sources/ingest.ts (`source` + `source_activity_id`, cross-source dedupe: the richer record replaces the stored one in
  place and keeps the runner's RPE, run type override and feedback; otherwise the duplicate is skipped). Never read a source-specific id column.
  `tests/sources/contract.test.ts` runs every registered source against fixtures.
- The block registry starts empty. Code must work with no block (`hasBlocks()`, `NO_BLOCK`) and must not special-case a
  block id; use block properties (`handWritten`, `base`, `paces`, `engine`).
- After changing `lib/analytics/run-metrics.ts`: bump `METRICS_VERSION` and run
  `npx tsx --env-file=.env.local scripts/backfill-run-metrics.mts --metrics`.
- Keep `npx tsc --noEmit` and `npm test` green. `next build` must work without a database.
- No personal data in code, tests or fixtures.
- Local dev runs on port 3001 (`npm run dev`).
- Billing (Phase 4): what a user may do comes only from `lib/billing/entitlements.ts`; check it on the server with
  `requireFeature()` / `currentEntitlements()` (lib/billing/access.ts), never by reading the subscription row. Without
  `BILLING_ENABLED` everything is allowed (self-host). Never gate data export or account deletion. Data intake (any new
  source, import or push route) calls `intakeBlocked()` (lib/legal/intake.ts: Art. 9 consent + plan).
- A new user table is exported and deleted automatically (lib/account/data.ts reads the schema); mark secret columns
  in `SECRET_COLUMNS`.
- Onboarding (Phase 5): `lib/onboarding/` (pure flow + server checks), `/onboarding`; the dashboard layout redirects
  new accounts. No dead ends: an error says why, how to fix it and offers a button (`DraftFix`, lib/onboarding/race-plan.ts);
  `tests/onboarding/race-plan.test.ts` checks random inputs. Demo: `lib/demo/` (generator, read-only serving), `/demo/*` only with `DEMO_MODE=1`. A read-only scope
  (`runAsUser(…, { readOnly: true })`) makes the DB refuse every write and stays read-only for nested scopes; a new
  GET route the dashboard reads must be added to `lib/demo/routes.ts` or excluded in `tests/demo/serve.test.ts`.
- Methods follow the runner's run days, never the other way round: `lib/plan/generator/run-days.ts` (fit, minimum days per
  distance, order of the methods); a new template must pass `tests/plan/run-days.test.ts`.
- Generator changes: judge the finished plan (longest run, biggest week, 5–70 km starts), not that one comes out;
  `tests/plan/low-volume.test.ts` holds the minimum per distance. A plan below it is refused, never shown with a hint.
- After changes to the onboarding or the generator run `npm run simulate`: 1000 invented runners through the real routes, from
  the empty account to the plan page (`tests/onboarding/simulation/`; 240 of them run in every `npm test`). It fails on
  crashes, dead ends, suggestions that do not work and implausible plans. `SIM_SEED` = other people, `SIM_ONLY` = one again.
- A runner nothing is known about (`goalFrom: 'assumed'`): two weeks by feel, then a test run (`testKm`); its result sets the paces of
  the live plan (generator/retune.ts, retune-store.ts). Every session with a pace names its `zone`, or new paces miss it.
- `npm run score` rates 100 plans as a coach would (tests/plan/score/: 100 points minus reasons) and lives each one day by day with
  the engine. A report, not a gate; compare it before and after a generator or engine change. `SCORE_TURN=0…9` = the next situation,
  `SCORE_SEED` = other runners. Its limits are written out on purpose: never import the generator's constants there.
- Legal pages are templates: operator details only as `<Ph>…</Ph>` (`[PLATZHALTER: …]`), never invented.
- Every change on its own branch (`feature/…`, `fix/…`, `chore/…`) with a pull request to `main`.

## Pull requests and CI

- **No GitHub Actions:** The owner does not want to use any GitHub Actions minutes. Actions are disabled for this
  repository; never add, re-enable or trigger workflows (no `workflow_dispatch`, no `gh workflow run`), and never
  suggest CI services that bill the owner.
- The only gate before a merge is the local check: `npm run check -- --build --pr <nr>` (tsc, vitest, gitleaks over the
  branch, next build). It posts the result as a PR comment. Merge only when that comment for the current head commit
  says "Gesamt: **pass**"; after any push or rebase, run it again.
- Merge by rebase: `gh pr merge <nr> --rebase`. The PR must be on current `main` first: when
  `gh pr view <nr> --json mergeStateStatus` says `BEHIND`, rebase, push, and run the check again. Never `--auto`.
- Review pull requests locally with `npm run dev`; Vercel builds only `main`, there are no preview builds for branches.
- No pull requests for docs only: text and plan changes ride with the next code pull request.

<!-- ASTRYX:START -->
Astryx v0.7.18 · 174 components
CLI: run every command as `npx astryx <cmd>` (shown below as `astryx ...`).

SETUP (once, in app entry e.g. main.tsx) — without these, components render unstyled:
  import "@astryxdesign/core/reset.css";
  import "@astryxdesign/core/astryx.css";

WORKFLOW — start every page from a template, never from scratch:
1. `astryx build "<idea>"` — names the template to scaffold from and the parts it lacks.
2. `astryx template <name> <path>` — scaffold it; keep its frame, gap and padding; replace the content.
3. `astryx component <Name>` to read props before using one; `astryx template <Block>` prints a block example to read for a part it lacks. Astryx names differ from other libraries: buttons, badges, tokens and tabs take their text in `label` (Text, Heading and Link take children), booleans start with `is` or `has` (`isOpen`, `isDisabled`), and every input takes `value` and `onChange`.
Changing an existing page? Keep it: skip step 2 and add components inside its sections; read a block example when it helps.
Before you deliver a build, run `astryx doctor --built <dir>`; don't deliver it if it fails.
When asked to share a page as one file, run `astryx experimental export <page.tsx>`: the file opens anywhere and its controls work; `--reverse` gets the source back.

RULES:
- No <div> — components handle all layout and spacing.
- Read `astryx docs layout` before changing a template's frame.
- Dense data = rows (Table, List/Item), not Card-wrapped lists. Badge = counts only.
- Style with component props first, then Tailwind utilities backed by tokens. No raw hex/px.
- Palettes and custom colors go through the theme, never :root overrides; so does a denser or roomier app, never gap and padding changes page by page. A change to one kind of part (the sidebar, its selected item, the gaps in a form) is a theme change too, not props on one page. Run `astryx theme add <slug>` to import; in code, extend an imported theme to customize it; `theme eject <slug>` only forks source. See `astryx docs theme`.
- SELF-CHECK: re-read the file; replace any style={{…}}, raw <div>/<span>, imported .css/@apply, or hardcoded/arbitrary value (bg-[#fff], p-[13px]) with the component or a token-backed utility.

`astryx help` lists every command. Key ones beyond the workflow:
  search "<query>"   find any component / hook / doc / template
  discover <words>   integrations you could add
  docs <topic>       getting-started, principles, tokens, theme … (`astryx docs` lists all)
  docs cli           commands and API reference
  docs authoring     build an integration package, and every field it holds
  upgrade --from <old version> --apply   run after a dependency bump
To remove this block, run `astryx init --remove-agents`, which removes it from the agent files at the project root and in the folder you run it in; from any other file it leaves, delete everything from ASTRYX:START to ASTRYX:END.
<!-- ASTRYX:END -->
