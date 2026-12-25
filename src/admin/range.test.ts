import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isComparable, splitRequests } from './genuine.ts'
import { RANGE_KEYS, resolveRange } from './range.ts'

const now = Date.parse('2026-12-25T13:00:00Z')

for (const key of RANGE_KEYS) {
  void test(`${key}: both periods have equal length`, () => {
    const range = resolveRange(key, now)
    assert.equal(range.previousEndAt, range.startAt - 1)
    assert.equal(range.previousEndAt - range.previousStartAt, range.endAt - range.startAt)
  })
}

void test('delivered spam counts, undelivered spam is filtered, undelivered legit counts', () => {
  const range = resolveRange('30d', now)
  const row = (id: string, at: number, verdict: 'legit' | 'spam', delivered: boolean) => ({
    id,
    receivedAt: new Date(at).toISOString(),
    verdict,
    delivered,
  })
  const rows = [range.endAt - 2000, range.previousEndAt - 2000].flatMap((at) => [
    row('delivered spam', at, 'spam', true),
    row('undelivered spam', at, 'spam', false),
    row('undelivered legit', at + 1000, 'legit', false),
  ])
  const split = splitRequests(range, rows)
  assert.deepEqual(
    split.requests.map((request) => request.id),
    ['undelivered legit', 'delivered spam'],
  )
  assert.deepEqual(
    split.filtered.map((request) => request.id),
    ['undelivered spam'],
  )
  assert.equal(split.previousCount, 2)
})

void test('no comparison past the 180 days or with a cut list', () => {
  const comparable = (key: (typeof RANGE_KEYS)[number], truncated = false) =>
    isComparable(resolveRange(key, now), truncated, now)
  assert.deepEqual(
    RANGE_KEYS.map((key) => comparable(key)),
    [true, true, true, false],
  )
  assert.equal(comparable('30d', true), false)
})
