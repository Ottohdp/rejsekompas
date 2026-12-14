// Environment configuration for Rejsekompas data adapters.
// All keys are server-side only — never expose NEXT_PUBLIC for secrets.
// Copy .env.example to .env.local and fill in your keys.

export type EnvConfig = {
  // Flight data APIs
  aviationStackKey?: string;   // https://apilayer.com/products/aviationstack/ (100 req/month free)
  flightApiKey?: string;       // https://www.flightapi.io/ (20-30 free credits)

  // Hotel data APIs
  stayApiKey?: string;         // https://stayapi.com/ (50 free requests)
  hotelbedsKey?: string;       // https://developer.hotelbeds.com/ (50/day eval)
  hotelbedsSecret?: string;
  makcorpsKey?: string;        // https://makcorps.com/ (hotel price comparison)

  // Ktemia unified API
  ktemiaKey?: string;          // https://www.ktemia.com/ (100 req/month free)

  enableExperimentalTravelApis: boolean;

  /**
   * Failover: how long a provider is skipped after it fails (rate limit, auth,
   * timeout, HTTP error). Empty answers never trigger a cooldown.
   */
  fallbackCooldownSeconds: number;

  /** Comma-separated adapter priority, e.g. "flightapi,aviationstack". */
  adapterOrderFlights?: string;
  adapterOrderHotels?: string;

  // Cache
  cacheTtlSeconds: number;     // default 300 (5 min)
};

function getEnv(key: string, fallback: string): string {
  const v = process.env[key];
  return v ?? fallback;
}

export function loadEnv(): EnvConfig {
  const makcorpsKey = process.env.MAKORPS_KEY;
  return {
    aviationStackKey: process.env.AVIATIONSTACK_KEY ?? undefined,
    flightApiKey: process.env.FLIGHTAPI_KEY ?? undefined,
    stayApiKey: process.env.STAYAPI_KEY ?? undefined,
    hotelbedsKey: process.env.HOTELBEDS_KEY ?? undefined,
    hotelbedsSecret: process.env.HOTELBEDS_SECRET ?? undefined,
    makcorpsKey: makcorpsKey ?? undefined,
    ktemiaKey: process.env.KTEMIA_API_KEY ?? undefined,
    enableExperimentalTravelApis: getEnv("ENABLE_EXPERIMENTAL_TRAVEL_APIS", "false") === "true",
    fallbackCooldownSeconds: Number(getEnv("FALLBACK_COOLDOWN_SECONDS", "900")),
    adapterOrderFlights: process.env.ADAPTER_ORDER_FLIGHTS || undefined,
    adapterOrderHotels: process.env.ADAPTER_ORDER_HOTELS || undefined,
    cacheTtlSeconds: Number(getEnv("CACHE_TTL_SECONDS", "300")),
  };
}

export const env: EnvConfig = loadEnv();
