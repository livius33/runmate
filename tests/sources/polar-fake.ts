// A stand-in for Polar AccessLink (lib/sources/polar/api.ts setPolarFetchForTests): synthetic JSON in the shapes of the
// v3 docs (exercise list, sleep, Nightly Recharge), FIT files from the test fixtures, and the OAuth/registration
// endpoints. Every request is logged (method + URL + auth header kind) so tests can check what was sent.
import { setPolarFetchForTests } from '@/lib/sources/polar/api'
import type { PolarExercise } from '@/lib/sources/polar/map'
import { fitFile } from './fixtures'

export function exercise(i: number, startLocal: string, sport = 'RUNNING', detailed: string | null = null, km = 10): PolarExercise {
  return {
    id: `EX${1000 + i}`,
    start_time: startLocal,
    start_time_utc_offset: 120,
    duration: `PT${Math.floor((km * 330) / 60)}M${(km * 330) % 60}S`,
    calories: km * 70,
    distance: km * 1000,
    heart_rate: { average: 145, maximum: 168 },
    sport,
    detailed_sport_info: detailed ?? sport,
  }
}

export const sleepJson = () => ({ date: '2026-05-10', light_sleep: 15000, deep_sleep: 5400, rem_sleep: 6600, sleep_score: 82 })
export const rechargeJson = () => ({ date: '2026-05-10', heart_rate_avg: 49, heart_rate_variability_avg: 58, nightly_recharge_status: 4 })

export interface FakePolar {
  exercises: PolarExercise[]
  sleep: Record<string, unknown>
  recharge: Record<string, unknown>
  status: Record<string, number>           // URL substring → forced HTTP status
  token: { access_token: string; token_type: string; expires_in: number; x_user_id: number } | null
  log: { method: string; url: string; auth: 'basic' | 'bearer' | 'none'; body?: string }[]
  restore(): void
}

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } })

export function installFakePolar(): FakePolar {
  const fake: FakePolar = {
    exercises: [], sleep: {}, recharge: {}, status: {},
    token: { access_token: 'polar-test-token', token_type: 'bearer', expires_in: 315359999, x_user_id: 4242 },
    log: [],
    restore: () => setPolarFetchForTests(null),
  }
  setPolarFetchForTests(async (url, init) => {
    const method = (init?.method ?? 'GET').toUpperCase()
    const h = new Headers(init?.headers)
    const a = h.get('authorization') ?? ''
    fake.log.push({ method, url, auth: a.startsWith('Basic ') ? 'basic' : a.startsWith('Bearer ') ? 'bearer' : 'none', body: typeof init?.body === 'string' ? init.body : init?.body?.toString() })
    const forced = Object.entries(fake.status).find(([k]) => url.includes(k))
    if (forced) return new Response(null, { status: forced[1] })
    const u = new URL(url)
    if (u.host === 'polarremote.com') return fake.token ? json(fake.token) : json({ error: 'invalid_grant' }, 400)
    const path = u.pathname.replace(/^\/v3/, '')
    if (method === 'POST' && path === '/users') return json({ 'polar-user-id': 4242 })
    if (method === 'DELETE' && path.startsWith('/users/')) return new Response(null, { status: 204 })
    if (path === '/exercises') return json(fake.exercises)
    const fit = /^\/exercises\/([^/]+)\/fit$/.exec(path)
    if (fit) return fake.exercises.some((e) => e.id === fit[1]) ? new Response(fitFile() as BodyInit, { status: 200 }) : new Response(null, { status: 404 })
    const sleep = /^\/users\/sleep\/(\d{4}-\d{2}-\d{2})$/.exec(path)
    if (sleep) return fake.sleep[sleep[1]] ? json(fake.sleep[sleep[1]]) : new Response(null, { status: 204 })
    const nr = /^\/users\/nightly-recharge\/(\d{4}-\d{2}-\d{2})$/.exec(path)
    if (nr) return fake.recharge[nr[1]] ? json(fake.recharge[nr[1]]) : new Response(null, { status: 204 })
    return new Response(null, { status: 404 })
  })
  return fake
}
