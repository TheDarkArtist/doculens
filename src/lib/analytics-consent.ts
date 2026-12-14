// Sec-GPC and DNT both mean the user opts out of tracking. Missing headers mean no send.
export function mayTrackAnalytics(headers: Headers | undefined): boolean {
  if (!headers) return false
  return headers.get('sec-gpc') !== '1' && headers.get('dnt') !== '1'
}
