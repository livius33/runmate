// The waitlist is gone; what is left is deleting unconfirmed addresses after 7 days, as the form promised.
import { afterAll, beforeEach, expect, it } from 'vitest'
import { purgeWaitlist } from '@/lib/waitlist'
import { useFakeDb } from '../scope/fake-db'

const fake = useFakeDb()
afterAll(() => fake.restore())
beforeEach(() => { fake.log.length = 0 })

it('löscht nur unbestätigte Einträge, die älter als 7 Tage sind', async () => {
  await purgeWaitlist(1_000_000)
  expect(fake.log).toHaveLength(1)
  expect(fake.log[0].sql).toMatch(/^delete from "waitlist" where .*"confirmed_at" is null and .*"created_at" < \$1/)
  expect(fake.log[0].params).toEqual([1_000_000 - 7 * 86_400])
})
