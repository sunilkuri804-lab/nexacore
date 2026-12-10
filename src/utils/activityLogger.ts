export function logUserActivity(
  action: string,
  details: Record<string, unknown> | string = {}
): void {
  if (typeof window === 'undefined') return;
  try {
    void fetch('/api/log-activity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, details }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Never interrupt user actions if activity logging is unavailable
  }
}
