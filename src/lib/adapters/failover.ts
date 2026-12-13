import { DataSourceKind, SearchResult } from "@/lib/adapters/base";
import { withTimeout } from "@/lib/utils";

export type FailureKind =
  | "rate_limited"
  | "auth"
  | "timeout"
  | "http"
  | "config"
  | "no_results"
  | "empty"
  | "unknown";

export type AdapterAttempt = {
  adapter: string;
  /** success = returned usable offers, empty = answered with nothing usable, error = failed, skipped = in cooldown */
  outcome: "success" | "empty" | "error" | "skipped";
  kind?: FailureKind;
  durationMs: number;
};

/** Classify an adapter error string into a failure kind we can act on. */
export function classifyFailure(error?: string): FailureKind {
  const msg = (error ?? "").toLowerCase();
  if (!msg) return "empty";
  if (/no location|no makcorps city id|no hotel id|no offers|\b404\b/.test(msg)) return "no_results";
  if (msg.includes("rate_limited") || msg.includes("429") || msg.includes("rate limit") || msg.includes("quota") || msg.includes("limit reached")) {
    return "rate_limited";
  }
  if (msg.includes("401") || msg.includes("403") || msg.includes("unauthorized") || msg.includes("forbidden") || msg.includes("invalid key") || msg.includes("invalid api key")) {
    return "auth";
  }
  if (msg.includes("timed out") || msg.includes("timeout") || msg.includes("aborted")) return "timeout";
  if (msg.includes("no key") || msg.includes("no destination") || msg.includes("missing airport codes") || msg.includes("no destination code")) {
    return "config";
  }
  if (msg.includes("no_results") || msg.includes("no results")) return "no_results";
  if (/\b(5\d\d)\b/.test(msg)) return "http";
  if (/\b(4\d\d)\b/.test(msg)) return "http";
  return "unknown";
}

/**
 * How long an adapter is parked after a given failure, in seconds.
 * Empty/no-result answers never park the adapter.
 */
export function cooldownFor(kind: FailureKind, baseSeconds: number): number {
  if (!Number.isFinite(baseSeconds) || baseSeconds <= 0) return 0;
  switch (kind) {
    case "rate_limited":
      return baseSeconds * 4; // quota windows recover slowly
    case "auth":
      return baseSeconds * 2; // a bad key will not fix itself quickly
    case "timeout":
      return Math.round(baseSeconds / 4);
    case "http":
      return Math.round(baseSeconds / 2);
    case "unknown":
      return Math.round(baseSeconds / 2);
    case "config":
    case "no_results":
    case "empty":
      return 0;
  }
}

export type ChainOptions<TAdapter extends AdapterLike, TInput, TOffer> = {
  /** "flights" / "hotels" — used in log lines. */
  label: string;
  adapters: TAdapter[];
  /** Call one adapter. */
  call: (adapter: TAdapter, input: TInput) => Promise<SearchResult<TOffer>>;
  /** True when an offer carries a usable price. */
  isValidItem: (offer: TOffer) => boolean;
  timeoutMs?: number;
  cooldownSeconds?: number;
  /** Injectable clock for deterministic tests. */
  now?: () => number;
};

type AdapterLike = { readonly name: string; readonly kind: DataSourceKind };

export type ChainRun<TOffer> = {
  result: SearchResult<TOffer>;
  attempts: AdapterAttempt[];
};

export class AdapterChain<TAdapter extends AdapterLike, TInput, TOffer> {
  private adapters: TAdapter[];
  private cooldowns = new Map<string, { until: number; kind: FailureKind }>();
  private opts: ChainOptions<TAdapter, TInput, TOffer> & { timeoutMs: number; cooldownSeconds: number; now: () => number };

  constructor(options: ChainOptions<TAdapter, TInput, TOffer>) {
    this.opts = {
      ...options,
      timeoutMs: options.timeoutMs ?? 15000,
      cooldownSeconds: options.cooldownSeconds ?? 900,
      now: options.now ?? (() => Date.now()),
    };
    this.adapters = options.adapters;
  }

  /** Adapter names in the order they will be tried. */
  order(): string[] {
    return this.adapters.map((adapter) => adapter.name);
  }

  /** Adapters currently parked, and why. Used for diagnostics. */
  parked(): Array<{ adapter: string; kind: FailureKind; secondsLeft: number }> {
    const now = this.opts.now();
    const parked: Array<{ adapter: string; kind: FailureKind; secondsLeft: number }> = [];
    this.cooldowns.forEach((entry, adapter) => {
      if (entry.until > now) {
        parked.push({
          adapter,
          kind: entry.kind,
          secondsLeft: Math.ceil((entry.until - now) / 1000),
        });
      }
    });
    return parked;
  }

  /** Clear all cooldowns (used by tests and by an explicit retry). */
  reset(): void {
    this.cooldowns.clear();
  }

  async run(input: TInput): Promise<ChainRun<TOffer>> {
    const attempts: AdapterAttempt[] = [];
    for (const adapter of this.adapters) {
      const started = this.opts.now();
      const parked = this.cooldowns.get(adapter.name);
      if (parked && parked.until > started) {
        attempts.push({ adapter: adapter.name, outcome: "skipped", kind: parked.kind, durationMs: 0 });
        continue;
      }

      // Some providers return a failure as an empty result, others throw.
      // Never retain raw diagnostics: they can contain URLs with credentials.
      let kind: FailureKind;
      try {
        const raw = await withTimeout(this.opts.call(adapter, input), this.opts.timeoutMs, this.opts.label);
        const items = raw.items.filter(this.opts.isValidItem);
        if (items.length) {
          this.cooldowns.delete(adapter.name);
          attempts.push({ adapter: adapter.name, outcome: "success", durationMs: this.opts.now() - started });
          const { source, usedMock } = raw;
          return { result: { items, source, adapter: adapter.name, usedMock, attempts }, attempts };
        }
        kind = classifyFailure(raw.error);
      } catch (error) {
        kind = classifyFailure(error instanceof Error ? error.message : String(error));
      }

      const outcome = kind === "empty" || kind === "no_results" ? "empty" : "error";
      attempts.push({ adapter: adapter.name, outcome, kind, durationMs: this.opts.now() - started });
      const seconds = cooldownFor(kind, this.opts.cooldownSeconds);
      if (adapter.kind !== "mock" && seconds > 0) {
        this.cooldowns.set(adapter.name, { until: this.opts.now() + seconds * 1000, kind });
      }
    }

    const last = this.adapters[this.adapters.length - 1];
    return {
      result: {
        items: [], source: last?.kind ?? "mock", adapter: last?.name ?? "none",
        usedMock: last?.kind === "mock", error: "Ingen adaptere kunne levere data.", attempts,
      },
      attempts,
    };
  }
}

/**
 * Resolve adapter order from a comma-separated env value.
 * Names listed in the env value come first (in that order); any registered
 * adapter that is not mentioned keeps its default position afterwards, so a
 * typo in the env var can never silently drop a provider.
 */
export function resolveAdapterOrder<T extends AdapterLike>(adapters: T[], envValue?: string): T[] {
  const wanted = (envValue ?? "")
    .split(",")
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);
  if (wanted.length === 0) return adapters;

  const byName = new Map(adapters.map((adapter) => [adapter.name.toLowerCase(), adapter]));
  const ordered: T[] = [];
  for (const name of wanted) {
    const adapter = byName.get(name);
    if (adapter && adapter.kind !== "mock" && !ordered.includes(adapter)) ordered.push(adapter);
  }
  for (const adapter of adapters) {
    if (!ordered.includes(adapter)) ordered.push(adapter);
  }
  return ordered;
}
