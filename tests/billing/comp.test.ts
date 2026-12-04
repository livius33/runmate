// Complimentary accounts (COMP_EMAILS): a verified email on the list has Plus for good, whatever the subscription says.
import { describe, expect, it } from 'vitest'
import { PLUS_FEATURES, entitlements, isCompEmail, stateNotice, type Feature, type SubscriptionLike } from '@/lib/billing/entitlements'

const NOW = 1_800_000_000
const DAY = 86_400
const sub = (s: Partial<SubscriptionLike>): SubscriptionLike => ({ status: 'active', tier: null, trialEndsAt: null, currentPeriodEnd: null, cancelAtPeriodEnd: false, ...s })
const LIST = 'owner@example.com, Tester@Example.com ,'
const comp = (email: string | null) => ({ email, list: LIST })
const hasPlus = (e: ReturnType<typeof entitlements>) => PLUS_FEATURES.every((f: Feature) => e.features[f])

describe('COMP_EMAILS', () => {
  it('comp-Adresse hat vollen Plus-Umfang: ohne Abo, mit abgelaufener Testphase, gekündigt', () => {
    for (const s of [null, sub({ status: 'trialing', trialEndsAt: NOW - DAY }), sub({ status: 'canceled', tier: 'plus' }), sub({ tier: 'plus', cancelAtPeriodEnd: true, currentPeriodEnd: NOW - 1 })]) {
      const e = entitlements(s, NOW, true, comp('owner@example.com'))
      expect(e.state).toBe('comp')
      expect(hasPlus(e)).toBe(true)
      expect(e.maxLivePlans).toBe(Infinity)
      expect(e.billing).toBe(true)
      expect(e.cancelAtPeriodEnd).toBe(false)
      expect(e.trialEndsAt).toBeNull()
      expect(e.periodEnd).toBeNull()
      expect(stateNotice(e, NOW)).toBeNull()
    }
  })

  it('Groß-/Kleinschreibung und Leerzeichen sind egal', () => {
    expect(isCompEmail({ email: '  OWNER@example.COM ', list: LIST })).toBe(true)
    expect(isCompEmail({ email: 'tester@example.com', list: LIST })).toBe(true)
    expect(isCompEmail({ email: 'other@example.com', list: LIST })).toBe(false)
    expect(isCompEmail({ email: 'owner@example.com', list: 'x@example.com,owner@example.com' })).toBe(true)
  })

  it('Teiladressen zählen nicht', () => {
    expect(isCompEmail({ email: 'owner@example.co', list: LIST })).toBe(false)
    expect(isCompEmail({ email: 'wner@example.com', list: LIST })).toBe(false)
  })

  it('unverifizierte oder fehlende Adresse (null) ist nie comp', () => {
    for (const email of [null, undefined, '', '   ']) {
      expect(isCompEmail({ email, list: LIST })).toBe(false)
      expect(entitlements(null, NOW, true, { email, list: LIST }).state).toBe('free')
    }
    expect(isCompEmail({ email: '', list: ',, ,' })).toBe(false)
  })

  it('leere oder fehlende Variable: Verhalten unverändert', () => {
    for (const list of ['', '  ', ',', null, undefined]) {
      for (const s of [null, sub({ status: 'trialing', trialEndsAt: NOW + DAY }), sub({ tier: 'plus' })]) {
        expect(entitlements(s, NOW, true, { email: 'owner@example.com', list })).toEqual(entitlements(s, NOW, true))
      }
    }
  })

  it('ohne BILLING_ENABLED unverändert (self-host)', () => {
    const e = entitlements(null, NOW, false, comp('owner@example.com'))
    expect(e).toEqual(entitlements(null, NOW, false))
    expect(e.state).toBe('self-host')
  })

  it('andere Konten bleiben unberührt: Free bleibt Free, Plus-Abo bleibt Plus', () => {
    expect(entitlements(null, NOW, true, comp('other@example.com')).state).toBe('free')
    expect(entitlements(sub({ tier: 'plus' }), NOW, true, comp('other@example.com')).state).toBe('plus')
  })
})
