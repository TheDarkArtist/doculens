import { canTenant } from '@tdacorp/identity-sdk'

// ADR 0259: `claims` is the payload of a token ALREADY VERIFIED by verifyAccessToken. Absent or malformed is a deny.

export const CODES = {
  read: 'doculens.document.read',
  review: 'doculens.document.review',
  admin: 'doculens.admin',
} as const

/** The doculens codes a verified token holds in its own tenant; empty when the claim is absent or malformed. */
export function grantedCodes(claims: Readonly<Record<string, unknown>>): string[] {
  const { tid } = claims
  if (typeof tid !== 'string' || tid === '') return []
  return Object.values(CODES).filter((code) => canTenant(claims, code, { tid }))
}

/** Whether a session's stored codes grant `code` in the tenant the request acts in (`expectedTid`); a different tid denies. */
export const sessionCan = (session: { tid: string; codes: readonly string[] }, code: string, expectedTid: string | null): boolean =>
  expectedTid !== null && canTenant({ tid: session.tid, authz: { tenant: session.codes } }, code, { tid: expectedTid })
