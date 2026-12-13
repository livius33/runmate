// A stand-in for intervals.icu (lib/sources/intervals/api.ts setIntervalsFetchForTests): synthetic JSON in the shapes of
// its API description, FIT files from the fixtures, the OAuth endpoints and the calendar. Every request is logged.
import { gzipSync } from 'node:zlib'
import { setIntervalsFetchForTests } from '@/lib/sources/intervals/api'
import type { IcuActivity } from '@/lib/sources/intervals/map'
import { fitFile, gpxFile } from './fixtures'

export const icuActivity = (i: number, local: string, type = 'Run', km = 10): IcuActivity => ({
  id: `i${1000 + i}`, type, source: 'GARMIN_CONNECT', name: `Einheit ${i}`,
  start_date_local: local, start_date: new Date(Date.parse(`${local}Z`) - 2 * 3600_000).toISOString().replace('.000Z', 'Z'),
  distance: km * 1000, moving_time: km * 330, elapsed_time: km * 335, total_elevation_gain: 42,
  average_speed: 1000 / 330, max_speed: 4.4, average_heartrate: 145, max_heartrate: 168, average_cadence: 86, calories: km * 70,
})
export const icuNight = () => ({ id: '2026-05-10', sleepSecs: 27000, sleepScore: 82, hrv: 58, hrvSDNN: 90, avgSleepingHR: 49, restingHR: 46 })

export interface FakeIntervals {
  activities: IcuActivity[]
  wellness: Record<string, unknown>
  events: Record<string, Record<string, unknown>>
  status: Record<string, number>             // path substring → forced HTTP status
  original: 'fit.gz' | 'gpx' | 'none'
  token: string | null
  log: { method: string; path: string; bearer: string | null; body: string | null }[]
  restore(): void
}

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } })

export function installFakeIntervals(): FakeIntervals {
  const fake: FakeIntervals = { activities: [], wellness: {}, events: {}, status: {}, original: 'fit.gz', token: 'icu-test-token', log: [], restore: () => setIntervalsFetchForTests(null) }
  setIntervalsFetchForTests(async (url, init) => {
    const u = new URL(url), method = init?.method ?? 'GET', path = u.pathname.replace('/api/v1', '')
    const body = init?.body == null ? null : String(init.body)
    fake.log.push({ method, path, bearer: new Headers(init?.headers).get('authorization')?.replace('Bearer ', '') ?? null, body })
    const forced = Object.entries(fake.status).find(([k]) => path.includes(k))
    if (forced) return new Response(null, { status: forced[1] })
    if (path === '/api/oauth/token') return fake.token ? json({ token_type: 'Bearer', access_token: fake.token, athlete: { id: 'i1', name: 'Test' } }) : json({ error: 'invalid' }, 400)
    if (path === '/disconnect-app') return new Response(null, { status: 200 })
    if (path === '/athlete/0/activities') {
      const oldest = u.searchParams.get('oldest')!, limit = Number(u.searchParams.get('limit') ?? 1e9)
      return json(fake.activities.filter((a) => a.start_date_local == null || String(a.start_date_local) >= oldest).slice(0, limit))
    }
    const night = /^\/athlete\/0\/wellness\/(.+)$/.exec(path)
    if (night) return fake.wellness[night[1]] ? json(fake.wellness[night[1]]) : new Response(null, { status: 404 })
    if (path === '/athlete/0/events/bulk') { for (const e of JSON.parse(body!)) fake.events[e.external_id] = e; return json([]) }
    if (path === '/athlete/0/events/bulk-delete') { for (const e of JSON.parse(body!)) delete fake.events[e.external_id]; return json({}) }
    if (path.endsWith('/fit-file')) return new Response(gzipSync(fitFile()) as BodyInit)
    if (path.endsWith('/file')) return fake.original === 'none' ? new Response(null, { status: 404 }) : new Response((fake.original === 'gpx' ? gzipSync(gpxFile()) : gzipSync(fitFile())) as BodyInit)
    return new Response(null, { status: 404 })
  })
  return fake
}
