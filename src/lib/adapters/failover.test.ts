// Failover chain: a failed provider must not be called again, the next API must
// take over, and every attempt must be visible in the result.
import { afterEach, expect, it, vi } from "vitest";
import { AdapterChain, classifyFailure, cooldownFor, resolveAdapterOrder } from "./failover";
import type { SearchResult } from "./base";

type Offer = { price: number };

type StubAdapter = {
  readonly name: string;
  readonly kind: "api" | "scraping" | "mock";
};

function ok(items: Offer[], adapter: string): SearchResult<Offer> {
  return { items, source: "api", adapter, usedMock: false };
}

function empty(adapter: string, error?: string): SearchResult<Offer> {
  return { items: [], source: "api", adapter, usedMock: false, error };
}

function build(
  handlers: Record<string, () => Promise<SearchResult<Offer>>>,
  order: string[],
  opts: { now?: () => number; cooldownSeconds?: number } = {}
) {
  const calls: string[] = [];
  const adapters: StubAdapter[] = order.map((name) => ({
    name,
    kind: name === "mock" ? ("mock" as const) : ("api" as const),
  }));
  const chain = new AdapterChain<StubAdapter, void, Offer>({
    label: "test",
    adapters,
    call: (adapter) => {
      calls.push(adapter.name);
      return handlers[adapter.name]();
    },
    isValidItem: (offer) => Number.isFinite(offer.price) && offer.price > 0,
    cooldownSeconds: opts.cooldownSeconds ?? 900,
    now: opts.now,
  });
  return { chain, calls };
}

afterEach(() => vi.restoreAllMocks());

it("moves to the next api when the first one is rate limited", async () => {
  const { chain, calls } = build(
    {
      ktemia: async () => empty("ktemia", "rate_limited: Ktemia search HTTP 429"),
      stayapi: async () => ok([{ price: 1200 }], "stayapi"),
      mock: async () => ok([{ price: 1 }], "mock"),
    },
    ["ktemia", "stayapi", "mock"]
  );

  const { result, attempts } = await chain.run();

  expect(calls).toEqual(["ktemia", "stayapi"]);
  expect(result.items).toEqual([{ price: 1200 }]);
  expect(result.adapter).toBe("stayapi");
  expect(attempts.map((a) => a.outcome)).toEqual(["error", "success"]);
});

it("parks a failed provider so the next search skips it", async () => {
  const handlers = {
    ktemia: vi.fn(async () => {
      throw new Error("Ktemia search HTTP 429");
    }),
    stayapi: vi.fn(async () => ok([{ price: 900 }], "stayapi")),
    mock: vi.fn(async () => ok([{ price: 1 }], "mock")),
  };
  const { chain, calls } = build(handlers, ["ktemia", "stayapi", "mock"]);

  const first = await chain.run();
  expect(handlers.ktemia).toHaveBeenCalledTimes(1);
  expect(first.attempts[0]).toMatchObject({ adapter: "ktemia", outcome: "error", kind: "rate_limited" });

  const second = await chain.run();
  // ktemia is in cooldown: not called a second time, and stayapi still answers.
  expect(calls).toEqual(["ktemia", "stayapi", "stayapi"]);
  expect(handlers.ktemia).toHaveBeenCalledTimes(1);
  expect(second.attempts[0]).toMatchObject({ adapter: "ktemia", outcome: "skipped" });
  expect(second.result.adapter).toBe("stayapi");
});

it("switches after timeout and clears the timer when the backup succeeds", async () => {
  vi.useFakeTimers();
  try {
    const { chain, calls } = build({
      slow: () => new Promise(() => {}),
      backup: async () => ok([{ price: 99 }], "backup"),
    }, ["slow", "backup"]);
    const pending = chain.run();
    await vi.advanceTimersByTimeAsync(15000);
    const { result, attempts } = await pending;
    expect(calls).toEqual(["slow", "backup"]);
    expect(attempts[0].kind).toBe("timeout");
    expect(result.adapter).toBe("backup");
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

it("retries the provider once the cooldown has expired", async () => {
  let clock = 0;
  const handlers = {
    ktemia: vi.fn(async () => {
      throw new Error("Ktemia search HTTP 500");
    }),
    mock: vi.fn(async () => ok([{ price: 1 }], "mock")),
  };
  const { chain } = build(handlers, ["ktemia", "mock"], { now: () => clock, cooldownSeconds: 300 });

  await chain.run();
  expect(handlers.ktemia).toHaveBeenCalledTimes(1);

  clock += 301_000; // past the 150s cooldown for an http failure
  await chain.run();
  expect(handlers.ktemia).toHaveBeenCalledTimes(2);
});

it("does not park a provider that simply has no offers for this route", async () => {
  const handlers = {
    ktemia: vi.fn(async () => empty("ktemia", "NO_RESULTS")),
    mock: vi.fn(async () => ok([{ price: 1 }], "mock")),
  };
  const { chain } = build(handlers, ["ktemia", "mock"]);

  await chain.run();
  const second = await chain.run();

  expect(handlers.ktemia).toHaveBeenCalledTimes(2);
  expect(second.attempts[0]).toMatchObject({ adapter: "ktemia", outcome: "empty", kind: "no_results" });
});

it("ignores offers without a usable price and keeps falling through", async () => {
  const { chain, calls } = build(
    {
      aviationstack: async () => ({ items: [{ price: 0 }, { price: Number.NaN }], source: "api", adapter: "aviationstack", usedMock: false }),
      flightapi: async () => ok([{ price: 2500 }], "flightapi"),
      mock: async () => ok([{ price: 1 }], "mock"),
    },
    ["aviationstack", "flightapi", "mock"]
  );

  const { result } = await chain.run();

  expect(calls).toEqual(["aviationstack", "flightapi"]);
  expect(result.items).toEqual([{ price: 2500 }]);
});

it("parks an adapter that reports a rate limit as an empty result, not an exception", async () => {
  const handlers = {
    ktemia: vi.fn(async () => empty("ktemia", "rate_limited: Ktemia search HTTP 429")),
    stayapi: vi.fn(async () => ok([{ price: 700 }], "stayapi")),
    mock: vi.fn(async () => ok([{ price: 1 }], "mock")),
  };
  const { chain } = build(handlers, ["ktemia", "stayapi", "mock"]);

  await chain.run();
  const second = await chain.run();

  expect(handlers.ktemia).toHaveBeenCalledTimes(1); // parked after the first 429
  expect(second.attempts[0]).toMatchObject({ adapter: "ktemia", outcome: "skipped" });
  expect(second.result.adapter).toBe("stayapi");
});

it("keeps the mock adapter as the floor of the chain, never parked", async () => {
  const mockAnswer = (): SearchResult<Offer> => ({ items: [{ price: 4 }], source: "mock", adapter: "mock", usedMock: true });
  const handlers = {
    ktemia: vi.fn(async () => empty("ktemia", "rate_limited: 429")),
    mock: vi.fn(async () => mockAnswer()),
  };
  const { chain } = build(handlers, ["ktemia", "mock"]);

  await chain.run();
  const second = await chain.run();

  expect(handlers.mock).toHaveBeenCalledTimes(2);
  expect(second.result.items).toEqual([{ price: 4 }]);
  expect(second.result.usedMock).toBe(true);
});

it("reports every attempt when nothing in the chain produces offers", async () => {
  const { chain } = build(
    {
      ktemia: async () => empty("ktemia", "HTTP 503"),
      stayapi: async () => empty("stayapi", "HTTP 500"),
      mock: async () => empty("mock", "no offers"),
    },
    ["ktemia", "stayapi", "mock"]
  );

  const { result, attempts } = await chain.run();

  expect(result.items).toEqual([]);
  expect(attempts.map((a) => a.adapter)).toEqual(["ktemia", "stayapi", "mock"]);
});

it("keeps provider diagnostics out of successful results and cooldowns", async () => {
  const { chain } = build({
    first: async () => empty("first", "HTTP 429 private-diagnostic"),
    second: async () => { throw new Error("HTTP 503 private-diagnostic"); },
    third: async () => ok([{ price: 42 }], "third"),
  }, ["first", "second", "third"]);
  const first = await chain.run();
  const next = await chain.run();
  expect(JSON.stringify([first, next, chain.parked()])).not.toContain("private-diagnostic");
  expect(first.result.error).toBeUndefined();
  expect(next.attempts.map(a => a.outcome)).toEqual(["skipped", "skipped", "success"]);
});

it.each(["no location", 'no Makcorps city id for "Lisbon"', "no hotel id", "HTTP 404"])('does not park a route-specific miss: %s', async error => {
  const { chain } = build({ first: async () => empty("first", error) }, ["first"]);
  await chain.run();
  expect(chain.parked()).toEqual([]);
});

it("classifies provider errors into actionable kinds", () => {
  expect(classifyFailure("rate_limited: too many")).toBe("rate_limited");
  expect(classifyFailure("Ktemia search HTTP 429")).toBe("rate_limited");
  expect(classifyFailure('{"message":"Limit reached"}')).toBe("rate_limited");
  expect(classifyFailure("Ktemia search HTTP 403")).toBe("auth");
  expect(classifyFailure("no key")).toBe("config");
  expect(classifyFailure("stayapi hotels timed out after 15000ms")).toBe("timeout");
  expect(classifyFailure("NO_RESULTS")).toBe("no_results");
  expect(classifyFailure(undefined)).toBe("empty");
});

it("parks rate-limited providers for longer than a plain HTTP error", () => {
  expect(cooldownFor("rate_limited", 900)).toBe(3600);
  expect(cooldownFor("http", 900)).toBe(450);
  expect(cooldownFor("no_results", 900)).toBe(0);
});

it("lets an env var reorder adapters without dropping any", () => {
  const adapters: StubAdapter[] = [
    { name: "ktemia", kind: "api" },
    { name: "stayapi", kind: "api" },
    { name: "mock", kind: "mock" },
  ];

  expect(resolveAdapterOrder(adapters, "stayapi,ktemia").map((a) => a.name)).toEqual(["stayapi", "ktemia", "mock"]);
  expect(resolveAdapterOrder(adapters, "mock,stayapi,stayapi").map(a => a.name)).toEqual(["stayapi", "ktemia", "mock"]);
  expect(resolveAdapterOrder(adapters, "typo,stayapi").map((a) => a.name)).toEqual(["stayapi", "ktemia", "mock"]);
  expect(resolveAdapterOrder(adapters, "").map((a) => a.name)).toEqual(["ktemia", "stayapi", "mock"]);
});
