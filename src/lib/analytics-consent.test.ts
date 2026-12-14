import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mayTrackAnalytics } from './analytics-consent'

test('no analytics when Sec-GPC or DNT is 1, or when headers are unavailable', () => {
  assert.equal(mayTrackAnalytics(new Headers({ 'Sec-GPC': '1' })), false)
  assert.equal(mayTrackAnalytics(new Headers({ DNT: '1' })), false)
  assert.equal(mayTrackAnalytics(undefined), false)
  assert.equal(mayTrackAnalytics(new Headers()), true)
})
