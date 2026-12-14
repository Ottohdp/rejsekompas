import fs from "fs";
import path from "path";
import { expect, it } from "vitest";
import { fetchSunsetPrices, type SunsetCity, type SunsetOffer } from "./sunsetHotels";

// Live verification for the beach cities found by the sunset-domain scan.
// Excluded from `npm test` (see vitest.config.ts); run via `npm run test:sunsetbeach`.
// It reads the pending list, so it costs nothing once every city has been added
// to SUNSET_CITIES.

// The scan places the profile directory next to this project; an env override
// lets the scheduler point at its own copy.
const PENDING = process.env.SUNSET_BEACH_PENDING
  ?? "C:/Users/ottoh/AppData/Local/hermes/profiles/bot-manager/sunset-beach-pending.json";
const STATUS = process.env.SUNSET_BEACH_STATUS
  ?? "C:/Users/ottoh/AppData/Local/hermes/profiles/bot-manager/sunset-beach-status.json";

type Pending = { cities: Array<{ key: string; nameDa: string; baseUrl: string; destId: string }> };
type Result = { key: string; nameDa: string; version: string; offers: number; minDkk: number | null; maxDkk: number | null };

function readPending(): Pending["cities"] {
  if (!fs.existsSync(PENDING)) return [];
  const raw = JSON.parse(fs.readFileSync(PENDING, "utf8")) as Pending;
  if (!Array.isArray(raw.cities)) return [];
  // The scheduler verifies one city per process so a bot-1 city cannot poison
  // blockedUntil for the rest; SUNSET_BEACH_ONLY selects that single city.
  const only = process.env.SUNSET_BEACH_ONLY?.trim();
  return only ? raw.cities.filter(c => c.key === only) : raw.cities;
}

function writeStatus(payload: Record<string, unknown>) {
  fs.mkdirSync(path.dirname(STATUS), { recursive: true });
  fs.writeFileSync(STATUS, JSON.stringify(payload, null, 2) + "\n");
}

const STAY = { from: "2027-02-10", to: "2027-02-17", adults: 2, children: 0 };

const cities = readPending();

if (!cities.length) {
  it("live: no beach cities pending", () => {
    writeStatus({ state: "DONE", checkedAt: new Date().toISOString(), cities: [] });
    expect(true).toBe(true);
  });
} else {
  it("live: the platform answers a known-good control city", async () => {
    // If the control is throttled there is no point spending calls on the rest.
    const control: SunsetCity = {
      key: "copenhagen", nameDa: "København",
      baseUrl: "https://www.copenhagen-hotel.org", destId: "18846", version: "old",
    };
    const offers = await fetchSunsetPrices(control, STAY);
    expect(offers.length, "København returned no offers - platform still throttled").toBeGreaterThan(0);
  }, 60_000);

  it.each(cities)("live: %s returns stay prices", async city => {
    const base: SunsetCity = { ...city, version: "old" };
    // The scan found `js-hotellist-hotels` on these domains, which is the old
    // generation. Fall back to the new one if that assumption breaks.
    let offers: SunsetOffer[];
    let version = "old";
    try {
      offers = await fetchSunsetPrices(base, STAY);
    } catch {
      offers = [];
    }
    if (!offers.length) {
      version = "new";
      offers = await fetchSunsetPrices({ ...base, version: "new" }, STAY);
    }
    const totals = offers.map(o => o.totalDkk).filter(n => Number.isFinite(n) && n > 0);
    expect(totals.length, `${city.nameDa} produced no usable price`).toBeGreaterThan(0);

    const previous = fs.existsSync(STATUS)
      ? (JSON.parse(fs.readFileSync(STATUS, "utf8")) as { cities?: Result[] }).cities ?? []
      : [];
    const result: Result = {
      key: city.key, nameDa: city.nameDa, version, offers: totals.length,
      minDkk: Math.min(...totals), maxDkk: Math.max(...totals),
    };
    writeStatus({
      state: "READY",
      checkedAt: new Date().toISOString(),
      pending: cities.map(c => c.key),
      cities: [...previous.filter(p => p.key !== city.key), result],
    });
  }, 90_000);
}
