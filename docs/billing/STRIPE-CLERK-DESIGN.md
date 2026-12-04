# Pricing, users and access with Stripe + Clerk (design, not built)

Status: theoretical design, 2026-12-04. Nothing here is implemented. Today's code sells through **Paddle**
(lib/billing/paddle.ts, `subscription.paddle_*`); this document describes the replacement by **Stripe**, keeps
**Clerk** for login, and adds the tables for users, grants and admin actions. Billing has never been enabled in
production (no paying customers), so the switch needs no data migration of live subscriptions.

## 1 · Principles

1. **Clerk = identity only.** Who is this (user id, verified e-mail, MFA, sessions). No roles, no plan state in Clerk.
2. **Stripe = money only.** Customers, prices, checkout, invoices, tax, card updates, cancellation. Stripe is the
   source of truth for a subscription; our row is a cache that every webhook refreshes from the API.
3. **Postgres = what the app decides with.** Users, the subscription cache, grants, admin log. Every table keeps
   `user_id` and the `own()/mine()` rule.
4. **Features are code, not data.** What Free and Plus include stays in `lib/billing/entitlements.ts` (pure). The
   database stores *states* (paid, trial, grant), never feature lists, so a plan change is one reviewed commit and
   no row can drift.
5. Export and deletion are never gated (Art. 15/17/20 GDPR). Health data stays behind the Art. 9 consent.

## 2 · Price structure

| Plan | Price | How you get it | Features |
|---|---|---|---|
| **Free** | 0 € | every account after the trial | sync and import, analysis, insights, one live plan edited by hand, engine changes as suggestions, export, deletion |
| **Plus trial** | 0 € | 30 days from the first sign-in, no card | everything in Plus |
| **Plus monthly** | 9 € / month | Stripe Checkout | Free + the engine applies changes, whole-plan rebuild, several plans, own method, race-day tools, sleep/HRV in the plan |
| **Plus yearly** | 79 € / year (≈ 27 % off) | Stripe Checkout | as monthly |
| **Comp / tester** | 0 € | a grant (admin, see §5) | Plus, with an optional end date |
| **Self-host** | 0 € | no `BILLING_ENABLED` | everything, no prices shown |

Stripe objects: one Product `runmate Plus`, two Prices with `lookup_key` `plus_month` and `plus_year` (the code asks
for the lookup key, never a hard-coded price id). Prices include VAT (`tax_behavior: inclusive`) so the German UI can
show 9 € flat. Promotion codes are allowed in Checkout (launch codes, clubs) without new code.

### Stripe vs. Paddle — the one real trade-off

| | Paddle (today) | Stripe |
|---|---|---|
| Seller towards the customer | Paddle (merchant of record) | **runmate / the operator** |
| EU VAT, invoices, OSS filing | Paddle does it | operator: VAT registration, OSS quarterly return; Stripe Tax computes and collects (extra fee) |
| Approx. cost on 9 € (EU card) | ~5 % + 0.50 $ ≈ 0.95 € | ~1.5 % + 0.25 € card + 0.7 % Billing + 0.5 % Tax ≈ 0.49 € |
| Payment methods | cards, PayPal, Apple/Google Pay | cards, SEPA debit, PayPal, Apple/Google Pay, Klarna … |
| Customer portal, dunning | yes | yes (Billing portal, Smart Retries) |

Fees are list prices at the time of writing; check them before deciding. **Decision for the owner:** Stripe is
cheaper and more flexible, but the operator becomes the seller and carries VAT/OSS and invoice duties (tax advisor).
If that is unwanted, keep Paddle or use Stripe's merchant-of-record offering where available.

## 3 · Tables

All timestamps are epoch seconds (`integer`), as in the existing schema. `user_id` is the Clerk user id (`text`).

### `app_user` — new: one row per account (mirror of Clerk + app role)

| Column | Type | Notes |
|---|---|---|
| `user_id` | text PK | Clerk `user_…` |
| `email` | text not null | primary e-mail from Clerk |
| `email_verified` | boolean not null | only verified addresses count for grants |
| `display_name` | text | optional |
| `role` | text not null default `'user'` | `'user'` \| `'admin'` (§5) |
| `created_at` | integer not null | first sign-in |
| `last_seen_at` | integer | stamped at most daily (moves here from `subscription`) |
| `deleted_at` | integer | set during deletion, row removed after the data is gone |

Written by the Clerk webhook (`user.created`, `user.updated`, `user.deleted`, Svix-verified as today) and lazily on
the first request if the webhook was late. Index on lower(`email`).

### `billing_customer` — new: user ↔ Stripe customer

| Column | Type | Notes |
|---|---|---|
| `user_id` | text PK | |
| `stripe_customer_id` | text unique not null | `cus_…`, created on the first checkout, never per checkout |
| `created_at` | integer not null | |

### `subscription` — existing table, provider columns replaced

| Column | Type | Notes |
|---|---|---|
| `user_id` | text PK | |
| `status` | text not null | `'trialing'` for the in-app trial; otherwise Stripe's status: `active`, `past_due`, `unpaid`, `canceled`, `incomplete`, `incomplete_expired`, `paused` |
| `tier` | text | `'plus'` or null |
| `interval` | text | `'month'` \| `'year'` |
| `trial_ends_at` | integer | in-app trial, no card |
| `stripe_subscription_id` | text | `sub_…`, index |
| `price_lookup_key` | text | `plus_month` \| `plus_year` |
| `current_period_end` | integer | |
| `cancel_at_period_end` | boolean not null | |
| `canceled_at` | integer | |
| `event_at` | integer | `created` of the last Stripe event applied; older events are ignored |
| `other_subscription_ids` | text[] | a second live subscription (double checkout) to cancel, as today |
| `checkout_started_at` | integer | 15-minute checkout lock, as today |
| `version` | integer not null | compare-and-set, as today |
| `notice_sent_at` | integer | retention reminder for idle Free accounts |
| `updated_at` | integer not null | |

`paddle_customer_id`, `paddle_subscription_id`, `price_id`, `other_subscription_seen` go; `last_seen_at` moves to `app_user`.

### `billing_events` — existing, now for Stripe

`event_id` (`evt_…`, PK), `user_id`, `type`, `occurred_at` (= event `created`), `processed_at`. Idempotency: an event
already in the table is acknowledged and skipped.

### `grants` — new: free or extended access without a payment

| Column | Type | Notes |
|---|---|---|
| `id` | text PK | uuid |
| `user_id` | text not null | index |
| `kind` | text not null | `'comp'` (operator, family), `'tester'`, `'promo'` (e.g. club partnership), `'support'` (goodwill after an outage) |
| `tier` | text not null | `'plus'` |
| `starts_at` | integer not null | |
| `ends_at` | integer | null = no end |
| `reason` | text | free text, shown to admins only |
| `granted_by` | text | admin `user_id`, or `'bootstrap'` |
| `created_at` | integer not null | |
| `revoked_at` | integer | null = in force |

A grant is active when `revoked_at is null and starts_at <= now and (ends_at is null or now < ends_at)`. It never
touches Stripe: a paying user with a grant keeps paying unless they cancel (the UI says so).

Bootstrap: `COMP_EMAILS` (env, see branch `feature/comp-accounts`) stays as the operator's own fallback, so the owner
has Plus even with an empty database; everything else goes through `grants`.

### `admin_audit` — new: who changed what

`id` (uuid PK), `actor_user_id`, `action` (`grant.create`, `grant.revoke`, `role.set`, `subscription.cancel`,
`account.delete`), `target_user_id`, `payload` (jsonb, no health data), `at`. Insert-only. Kept when the target
account is deleted, with `target_user_id` replaced by a hash (deletion must not keep a readable link to the person).

### Unchanged

`consents` (Art. 9), `settings`, `user_profile` and all training/health tables. Export and deletion
(lib/account/data.ts) pick up the new tables automatically; `stripe_customer_id` and `stripe_subscription_id` are not
secrets but are kept out of logs.

### Relations

```
Clerk user ──1:1── app_user ──1:1── subscription
                       │      └─1:1── billing_customer ──── Stripe customer ── Stripe subscription
                       ├─1:n── grants
                       ├─1:n── consents
                       └─1:n── admin_audit (as actor or target)
```

## 4 · Entitlements (what the app allows)

`entitlements()` stays pure and gets one more input:

```
input:  billingEnabled, subscription (cache row), activeGrants[], compEmail (bool), now
order:  1. !billingEnabled                    → 'self-host'  (everything)
        2. compEmail or an active grant       → 'comp'       (Plus; no prices, no upsell)
        3. status active|trialing* + tier     → 'plus'       (*Stripe-side trial, not used at launch)
        4. status past_due + tier             → 'past_due'   (Plus kept during Stripe's retry window)
        5. in-app trial running               → 'trial'      (Plus)
        6. otherwise                          → 'free'
```

`unpaid`, `incomplete`, `incomplete_expired`, `canceled` and `paused` count as Free. A cancellation at period end
stays Plus until `current_period_end`, also if Stripe's `deleted` event is late. The feature table (`PLUS_FEATURES`,
`FREE_FEATURES`) does not change. Server routes keep calling `requireFeature()` / `currentEntitlements()`; nothing
reads the subscription row directly.

## 5 · Roles

- **user** — the default.
- **admin** — `app_user.role = 'admin'`. Set once by `ADMIN_EMAILS` (env, verified address, applied on sign-in) or
  by hand in SQL; later only by another admin (audited).
- An admin page `/admin` (server-rendered, `requireAdmin()`): list accounts (e-mail, created, plan state, last
  seen), create/revoke grants, cancel a subscription, trigger an account deletion. **No access to training or health
  data** — Art. 9 needs-to-know; support works from what the user shares.
- Admin is not a plan: an admin without a grant or comp e-mail is a normal Free/Plus account for their own training.

## 6 · Flows

**Sign-up.** Clerk sign-up → webhook `user.created` → insert `app_user`, `subscription(status 'trialing',
trial_ends_at now + 30 d)`. Onboarding asks the Art. 9 consent before any data intake (unchanged).

**Upgrade.** `/api/billing/checkout` (withUser, checkout lock) → get or create the Stripe customer
(`metadata.user_id`) → Checkout Session `mode: subscription`, price by lookup key, `client_reference_id = user_id`,
`automatic_tax`, `allow_promotion_codes`, success/cancel URLs → redirect. The app shows Plus only after the webhook
has written the row (the success page polls for a few seconds).

**Webhook** `/api/billing/webhook` (public, raw body): verify the `Stripe-Signature`; skip known `event_id`s;
resolve the user from `metadata.user_id` or the customer; **re-fetch the subscription from the API** and write it
with compare-and-set (`version`, `event_at`). Events: `checkout.session.completed`,
`customer.subscription.created|updated|deleted|paused|resumed`, `invoice.paid`, `invoice.payment_failed`. A second
live subscription for the same user goes into `other_subscription_ids` and is cancelled.

**Change, payment method, invoices.** Stripe customer portal (`/api/billing/portal` creates a session). Monthly ↔
yearly with proration as configured in the portal.

**Cancellation (§ 312k BGB).** The portal cancels at period end; the public `/kuendigen` form (no login) stays and
calls `subscriptions.update(cancel_at_period_end: true)` after its existing checks. Both confirm on screen and by
Stripe's e-mail.

**Failed payment.** Stripe Smart Retries + reminder e-mails; `past_due` keeps Plus; after the last retry Stripe sets
`canceled` (or `unpaid`, as configured) → Free. No data is lost, the plan just stops adapting by itself.

**Account deletion.** User deletes in Settings (typed phrase) or Clerk `user.deleted` → cancel any live subscription
immediately (no refund rule needed for a monthly plan; yearly: pro-rata refund as the AGB say) → delete all user
rows (lib/account/data.ts) → delete the Clerk user. Stripe keeps the customer and invoices (tax retention, 10 years
in Germany); the app keeps nothing that links back except the hashed audit target.

**Daily reconcile (cron).** Compare every non-final subscription row with Stripe (as today with Paddle) to heal
missed webhooks; expire grants by date (no job needed, `ends_at` is read at request time).

## 7 · Environment variables

| Variable | Purpose |
|---|---|
| `BILLING_ENABLED` | turns prices and limits on (stage B) |
| `STRIPE_SECRET_KEY` | server API key (`sk_live_…` / `sk_test_…`) |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` for signature checks |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | only if Stripe.js is embedded; hosted Checkout does not need it |
| `COMP_EMAILS` | operator fallback for free Plus |
| `ADMIN_EMAILS` | who becomes admin on sign-in |
| Clerk: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SECRET` | unchanged |

`PADDLE_*` go away.

## 8 · Build order (when it is decided)

1. Schema: `app_user`, `billing_customer`, `grants`, `admin_audit`; `subscription` columns; migration
   (`npm run db:generate -- --name stripe-billing`). Clerk webhook writes `app_user`.
2. `entitlements()` with grants + comp; tests for the order in §4.
3. Stripe: checkout, webhook (signature, idempotency, re-fetch, CAS), portal, reconcile; delete lib/billing/paddle.ts.
4. `/kuendigen` and deletion on Stripe; AGB/Datenschutz texts (Stripe as processor, operator as seller).
5. `/admin` with grants and the audit log.
6. Test mode end to end (Stripe test clocks for renewal, failed payment, cancellation), then live keys.

## 9 · Open decisions for the owner

1. **Stripe (operator is the seller, VAT/OSS) or stay with Paddle (merchant of record)?**
2. Prices: keep 9 € / 79 €? SEPA debit on or off (cheaper, but slower failures)?
3. Trial: keep 30 days without a card, or a Stripe trial with card (higher conversion to paid, fewer sign-ups)?
4. Yearly cancellation: refund pro rata or run to the end of the year (AGB)?
5. Admin page in this repo (public, AGPL) — fine, the code holds no secrets — or a separate private tool?
