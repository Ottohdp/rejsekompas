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

  // Scraping toggle
  enableScraping: boolean;     // set "true" to allow headless scraping fallback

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
    enableScraping: getEnv("ENABLE_SCRAPING", "false") === "true",
    cacheTtlSeconds: Number(getEnv("CACHE_TTL_SECONDS", "300")),
  };
}

export const env: EnvConfig = loadEnv();
