import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { calculateJwkThumbprint, decodeJwt, decodeProtectedHeader, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { CODES } from './authz-claim'

process.env.DATABASE_URL ??= 'postgres://u@localhost:5432/x'

const ISSUER = 'https://id.test'
const CLIENT = 'doculens-client'
const ORIGIN = 'https://doculens.test'
const TID = '0190a000-0000-7000-8000-000000000001'

const env: Record<string, string> = {
  OIDC_ISSUER: ISSUER, OIDC_CLIENT_ID: CLIENT, APP_ORIGIN: ORIGIN, OIDC_KID: 'k1', OIDC_COOKIE_SECRET: 'x'.repeat(32),
}
mock.module(new URL('./env.ts', import.meta.url).href, { namedExports: { env } })
const revoked: string[] = []
mock.module(new URL('./revoked-session.ts', import.meta.url).href, {
  namedExports: { revokeSession: async (sid: string) => void revoked.push(sid), revokeSubject: async () => {}, isSessionRevoked: async () => false },
})
mock.module(new URL('../db/index.ts', import.meta.url).href, {
  namedExports: { db: { query: { tenants: { findFirst: async () => ({ id: 'tenant-row', identityTenantId: TID }) } } } },
})

test('sign-in proves the configured DPoP key at PAR and token; sign-out and back-channel logout work', async () => {
  const issuerKey = await generateKeyPair('ES256')
  const clientKey = await generateKeyPair('EdDSA', { extractable: true })
  const dpopKey = await generateKeyPair('ES256', { extractable: true })
  env.OIDC_PRIVATE_JWK = JSON.stringify(await exportJWK(clientKey.privateKey))
  env.OIDC_DPOP_PRIVATE_JWK = JSON.stringify(await exportJWK(dpopKey.privateKey))
  const jwks = { keys: [{ ...(await exportJWK(issuerKey.publicKey)), kid: 'i1', alg: 'ES256', use: 'sig' }] }
  const sign = (typ: string, claims: Record<string, unknown>) =>
    new SignJWT(claims).setProtectedHeader({ alg: 'ES256', kid: 'i1', typ }).setIssuer(ISSUER).setAudience(CLIENT)
      .setSubject('user-sub').setIssuedAt().setExpirationTime('5m').setJti(crypto.randomUUID()).sign(issuerKey.privateKey)

  const sent: Record<string, { proof: string | null; form: URLSearchParams }> = {}
  mock.method(globalThis, 'fetch', async (input: string | URL, init?: RequestInit) => {
    const { pathname } = new URL(input)
    if (pathname === '/.well-known/openid-configuration') {
      return Response.json({
        issuer: ISSUER, authorization_endpoint: `${ISSUER}/authorize`, token_endpoint: `${ISSUER}/token`,
        pushed_authorization_request_endpoint: `${ISSUER}/par`, jwks_uri: `${ISSUER}/.well-known/jwks.json`,
        end_session_endpoint: `${ISSUER}/logout`, id_token_signing_alg_values_supported: ['ES256'],
      })
    }
    if (pathname === '/.well-known/jwks.json') return Response.json(jwks)
    sent[pathname] = { proof: new Headers(init?.headers).get('dpop'), form: new URLSearchParams(String(init?.body)) }
    if (pathname === '/par') return Response.json({ request_uri: 'urn:par:1', expires_in: 60 }, { status: 201 })
    const nonce = sent['/par'].form.get('nonce')
    return Response.json({
      access_token: await sign('at+jwt', { tid: TID, sid: 'sid-1', authz: { v: 1, res: {}, tenant: [CODES.read] } }),
      id_token: await sign('JWT', { nonce, sid: 'sid-1' }),
      token_type: 'DPoP', expires_in: 300, scope: 'openid profile email',
    })
  })
  const { authRoutes } = await import('./identity')

  const login = await (await authRoutes()).login(new Request(`${ORIGIN}/api/auth/login`))
  assert.equal(login.status, 302)
  const state = sent['/par'].form.get('state')!
  const txn = login.headers.getSetCookie().find((c) => !c.includes('Max-Age=0'))!.split(';')[0]!
  const back = `${ORIGIN}/api/auth/callback?code=c1&state=${state}&iss=${encodeURIComponent(ISSUER)}`
  const callback = await (await authRoutes()).callback(new Request(back, { headers: { cookie: txn } }))
  assert.equal(callback.status, 200)
  assert.ok(callback.headers.getSetCookie().some((c) => c.startsWith('doculens_session=')))

  const jkt = await calculateJwkThumbprint(await exportJWK(dpopKey.publicKey))
  for (const path of ['/par', '/token']) {
    const { proof, form } = sent[path]!
    assert.ok(proof, `${path} carries a DPoP proof`)
    assert.equal(await calculateJwkThumbprint(decodeProtectedHeader(proof).jwk!), jkt)
    assert.equal(decodeJwt(form.get('client_assertion')!).aud, ISSUER)
  }

  const out = await (await authRoutes()).logout(new Request(`${ORIGIN}/api/auth/logout`, { method: 'POST', headers: { origin: ORIGIN } }))
  assert.equal(out.status, 303)
  assert.equal(out.headers.get('location'), `${ISSUER}/logout`)
  assert.ok(out.headers.getSetCookie().some((c) => c.startsWith('doculens_session=;')))

  const logoutToken = await sign('logout+jwt', { sid: 'sid-1', events: { 'http://schemas.openid.net/event/backchannel-logout': {} } })
  const bcl = await (await authRoutes()).backchannelLogout(new Request(`${ORIGIN}/api/auth/backchannel-logout`, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ logout_token: logoutToken }),
  }))
  assert.equal(bcl.status, 200)
  assert.deepEqual(revoked, ['sid-1'])
})
