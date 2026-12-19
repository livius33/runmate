// Who may sign up: ALLOWED_EMAILS opens only the /sign-up page (invite mode), SIGN_UP_OPEN everything without billing.
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@clerk/nextjs/server', () => ({ clerkClient: vi.fn() }))

const { signUpPageOpen, inviteMode } = await import('@/lib/server/invite')
const { signUpState } = await import('@/lib/marketing/site')
const { healthConsentRequired } = await import('@/lib/billing/config')

afterEach(() => { delete process.env.BILLING_ENABLED; delete process.env.SIGN_UP_OPEN; delete process.env.ALLOWED_EMAILS })

const set = (billing: boolean, list: string) => {
  if (billing) process.env.BILLING_ENABLED = '1'
  if (list) process.env.ALLOWED_EMAILS = list
}

describe('signUpPageOpen', () => {
  it.each([
    [false, '', false],
    [false, 'a@example.com', true],
    [true, '', true],
    [true, 'a@example.com', true],
  ])('Billing %s, Liste "%s" -> %s', (billing, list, open) => {
    set(billing, list)
    expect(signUpPageOpen()).toBe(open)
  })

  it('eine Liste nur aus Leerzeichen/Kommas zählt als leer', () => {
    set(false, ' , ,')
    expect(inviteMode()).toBe(false)
    expect(signUpPageOpen()).toBe(false)
  })
})

describe('signUpState (Marketing)', () => {
  it.each([
    [false, false, '', 'closed'],
    [false, false, 'a@example.com', 'closed'],
    [false, true, '', 'free'],
    [false, true, ' , ', 'free'],
    [false, true, 'a@example.com', 'closed'],
    [true, false, '', 'trial'],
    [true, true, '', 'trial'],
  ])('Billing %s, offen %s, Liste "%s" -> %s', (billing, open, list, state) => {
    set(billing, list)
    if (open) process.env.SIGN_UP_OPEN = '1'
    expect(signUpState()).toBe(state)
  })

  it('offen für alle: /sign-up ist offen und die Einwilligung für Gesundheitsdaten Pflicht', () => {
    expect(healthConsentRequired()).toBe(false)
    process.env.SIGN_UP_OPEN = '1'
    expect(signUpPageOpen()).toBe(true)
    expect(healthConsentRequired()).toBe(true)
  })
})
