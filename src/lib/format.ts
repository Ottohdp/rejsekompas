export function formatDKK(n: number) {
  return new Intl.NumberFormat("da-DK", { style: "currency", currency: "DKK" }).format(n);
}

export function formatDateShortDa(iso: string) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("da-DK", { day: "2-digit", month: "2-digit" });
}

// Prices are considered stale when fetched more than this long ago.
export const PRICE_STALE_MS = 5 * 60 * 1000; // 5 minutes

// Format a fetch timestamp as a short clock time, e.g. "14:07".
export function formatClockTimeDa(timestamp: number) {
  const d = new Date(timestamp);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

// A price is stale when we have no fetch time at all, or it is older than the
// allowed window. Stale prices can no longer be confirmed against the source.
export function isPriceStale(
  fetchedAt: number | null | undefined,
  now: number = Date.now(),
  maxAgeMs: number = PRICE_STALE_MS,
) {
  if (fetchedAt == null || !Number.isFinite(fetchedAt)) return true;
  return fetchedAt > now || now - fetchedAt >= maxAgeMs;
}
