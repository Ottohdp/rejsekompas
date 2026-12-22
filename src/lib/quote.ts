import type { QuoteProvenance } from "./types";

export function validQuote(quote: QuoteProvenance | undefined, adults: number, rooms?: number): quote is QuoteProvenance {
  return !!quote && quote.status === "indicative" && quote.currency === "DKK" &&
    !!quote.provider && !!quote.seller && Number.isFinite(quote.groupAmountDKK) && quote.groupAmountDKK > 0 &&
    quote.adults === adults && quote.rooms === rooms &&
    Number.isFinite(quote.fetchedAt) && quote.fetchedAt <= Date.now() && Date.now() - quote.fetchedAt < 300000;
}

export function sameMoney(left: unknown, right: unknown): boolean {
  return typeof left === "number" && typeof right === "number" &&
    Number.isFinite(left) && Number.isFinite(right) && left > 0 && right > 0 && left === right;
}

export function safeProviderUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password &&
      !["example.com", "localhost"].includes(url.hostname) ? url.href : "";
  } catch { return ""; }
}

export function scopeMatches(item: Record<string, unknown>, expected: Record<string, string | number>): boolean {
  return Object.entries(expected).every(([key, value]) => item[key] === undefined || item[key] === value);
}
