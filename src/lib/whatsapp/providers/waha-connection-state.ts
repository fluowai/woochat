export function toConnectionState(
  status?: string | null
): 'connected' | 'disconnected' | 'error' {
  const upper = String(status || '').toUpperCase();
  if (
    ['WORKING', 'CONNECTED', 'ONLINE', 'AUTHENTICATED'].some((s) =>
      upper.includes(s)
    )
  ) {
    return 'connected';
  }
  if (upper.includes('FAIL') || upper.includes('ERROR')) {
    return 'error';
  }
  return 'disconnected';
}
