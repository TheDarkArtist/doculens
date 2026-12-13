import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CODES, grantedCodes, sessionCan } from './authz-claim'

const tid = '0190a000-0000-7000-8000-000000000001'

test('absent or malformed authz denies', () => {
  for (const authz of [undefined, null, 'x', [], {}, { tenant: 'doculens.admin' }, { tenant: [1] }]) {
    assert.deepEqual(grantedCodes({ tid, authz }), [])
  }
  assert.deepEqual(grantedCodes({ authz: { tenant: [CODES.read] } }), [])
})

test('grantedCodes keeps only doculens codes', () => {
  const claims = { tid, authz: { v: 1, res: {}, tenant: [CODES.read, CODES.review, 'hyle.workspace.create'] } }
  assert.deepEqual(grantedCodes(claims), [CODES.read, CODES.review])
  assert.deepEqual(grantedCodes({ tid, authz: { v: 1, f: 2, s: [], r: {}, tenant: [CODES.read] } }), [CODES.read])
  assert.deepEqual(grantedCodes({ tid, authz: { v: 1, f: 3, tenant: [CODES.read] } }), [])
})

test('each former role check is driven by the stored codes and the request tenant', () => {
  const viewer = { tid, codes: [CODES.read] }
  const reviewer = { tid, codes: [CODES.read, CODES.review] }
  const admin = { tid, codes: [CODES.read, CODES.review, CODES.admin] }
  assert.deepEqual([viewer, reviewer, admin].map((s) => sessionCan(s, CODES.review, tid)), [false, true, true])
  assert.deepEqual([viewer, reviewer, admin].map((s) => sessionCan(s, CODES.admin, tid)), [false, false, true])
  assert.equal(sessionCan(admin, CODES.read, 'another-tenant'), false)
  assert.equal(sessionCan(admin, CODES.read, null), false)
})
