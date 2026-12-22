import { expect, it } from "vitest";
import { sameMoney, safeProviderUrl, validQuote, scopeMatches } from "./quote";

it("requires a fresh quote for the same group, rooms and known DKK amount", () => {
  const quote = { provider: "fixture", seller: "fixture", currency: "DKK" as const, groupAmountDKK: 1234, adults: 2, rooms: 1, fetchedAt: Date.now(), status: "indicative" as const };
  expect(validQuote(quote, 2, 1)).toBe(true);
  expect(validQuote(quote, 3, 1)).toBe(false);
  expect(validQuote(quote, 2, 2)).toBe(false);
  expect(validQuote({ ...quote, fetchedAt: Date.now() - 300001 }, 2, 1)).toBe(false);
  expect(validQuote({ ...quote, fetchedAt: Date.now() + 1000 }, 2, 1)).toBe(false);
  expect(validQuote({ ...quote, groupAmountDKK: NaN }, 2, 1)).toBe(false);
});

it("rejects mismatch in amount, observed scope and unsafe links", () => {
  expect(sameMoney(100, 100)).toBe(true);
  expect(sameMoney(100, 101)).toBe(false);
  expect(sameMoney(0, 0)).toBe(false);
  expect(scopeMatches({ adults: 3 }, { adults: 2 })).toBe(false);
  expect(safeProviderUrl("javascript:alert(1)")).toBe("");
  expect(safeProviderUrl("https://name:password@provider.test/")).toBe("");
  expect(safeProviderUrl("https://example.com/")).toBe("");
  expect(safeProviderUrl("https://provider.test/search")).toBe("https://provider.test/search");
});
