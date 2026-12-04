// Invite mode: ALLOWED_EMAILS opens the /sign-up page without billing; the marketing CTAs follow billing only.
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@clerk/nextjs/server', () => ({ clerkClient: vi.fn() }))

const { signUpPageOpen, inviteMode } = await import('@/lib/server/invite')
const { publicSignUp } = await import('@/lib/marketing/site')

afterEach(() => { delete process.env.BILLING_ENABLED; delete process.env.ALLOWED_EMAILS })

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

describe('publicSignUp (Marketing)', () => {
  it('bleibt bei der Warteliste, solange Billing aus ist, auch im Einladungsmodus', () => {
    set(false, 'a@example.com')
    expect(publicSignUp()).toBe(false)
  })
  it('öffnet mit Billing', () => {
    set(true, '')
    expect(publicSignUp()).toBe(true)
  })
})
