# Security

## Reporting a vulnerability

Please do not open a public issue for a security problem. Report it privately through GitHub:
**Security → Report a vulnerability** on this repository
(<https://github.com/livius33/runmate/security/advisories/new>).

Include what you found, how to reproduce it and which version or commit you tested. I aim to answer within
a week. Once a fix is released the advisory is published and you are credited, unless you prefer not to be.

## Scope

- The code in this repository, on the `main` branch.
- The hosted instance at runmate.dev. Please test with your own account only: no access to other
  people's data, no denial-of-service tests, no automated scanning that degrades the service.

Out of scope: vulnerabilities in third-party services runmate uses (Clerk, Paddle, Neon, Vercel, Garmin, Polar). Report
those to the vendor.

## What runmate stores

Training data is health-related personal data. Garmin credentials and sessions and Polar access tokens are encrypted at rest with
`ENCRYPTION_KEY`; payment data never reaches the app (Paddle handles it). If you self-host, keep `.env` out of
version control and rotate `ENCRYPTION_KEY`, `CRON_SECRET` and the webhook secrets if they may have leaked.

## Checks in this repository

There is no CI: before a merge, `npm run check -- --build --pr <nr>` runs the type check, the tests, a secret scan
over the branch (gitleaks) and the production build locally, and posts the result on the pull request. GitHub secret
scanning with push protection, Dependabot alerts and weekly Dependabot version updates for npm are enabled.

Errors reach the logs only through `lib/server/log.ts` (`logText`): never a query, its parameters or an error object.
JSON bodies of signed-in routes are capped at 256 KB (`lib/server/body.ts`).

## Known advisories

- **zod 3 — memory exhaustion on oversized constrained collections (GHSA-mrhx-c7xc-m3w5).** No zod 3 release fixes it;
  zod 4 is a breaking migration planned separately. Exposure in runmate: zod validates request bodies of signed-in
  users only, after the 256 KB body cap; the two record-shaped bodies (plan edits, runner profile) are refused before
  validation when they hold more entries than a plan or the questionnaire can have. A user can only slow their own
  request. Public routes (waitlist, cancellation form, Apple Health upload) have their own smaller caps.
