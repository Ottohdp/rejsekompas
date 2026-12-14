import fs from "fs";
import path from "path";
import { expect, it } from "vitest";
import { defaultFormValues as defaults } from "@/components/search/defaults";
import type { Property } from "./hotelCatalog";
import { readRates } from "./hotelRates";
import { hotelPage } from "./lisbonHotel";

// Live verification for Octorate beach properties found by a web scan.
// Excluded from `npm test`; run via `npm run test:octoratebeach`.
// It reads the pending list, so it costs nothing once every id is in the catalog.
const PENDING = process.env.OCTORATE_BEACH_PENDING
  ?? "C:/Users/ottoh/AppData/Local/hermes/profiles/bot-manager/octorate-beach-pending.json";
const STATUS = process.env.OCTORATE_BEACH_STATUS
  ?? "C:/Users/ottoh/AppData/Local/hermes/profiles/bot-manager/octorate-beach-status.json";

type PendingId = { id: string; name: string; city: string; country: string };
type Result = { id: string; name: string; amountEUR: number; nights: number; label: string };

function readPending(): PendingId[] {
  if (!fs.existsSync(PENDING)) return [];
  const raw = JSON.parse(fs.readFileSync(PENDING, "utf8")) as { ids?: PendingId[] };
  if (!Array.isArray(raw.ids)) return [];
  // The scheduler verifies one property per process so a blocked source cannot
  // poison the whole run; OCTORATE_BEACH_ONLY selects that single property.
  const only = process.env.OCTORATE_BEACH_ONLY?.trim();
  return only ? raw.ids.filter(c => c.id === only) : raw.ids;
}

function writeStatus(payload: Record<string, unknown>) {
  fs.mkdirSync(path.dirname(STATUS), { recursive: true });
  fs.writeFileSync(STATUS, JSON.stringify(payload, null, 2) + "\n");
}

// July 2027, one week, two adults - the same window the catalog pilot uses.
const stay = { departureDate: "2027-07-10", returnDate: "2027-07-17" };
const input = { ...defaults, ...stay, dateMode: "fixed" as const };

const ids = readPending();

if (!ids.length) {
  it("live: no Octorate beach ids pending", () => {
    writeStatus({ state: "DONE", checkedAt: new Date().toISOString(), ids: [] });
    expect(true).toBe(true);
  });
} else {
  it.each(ids)("live: Octorate %s returns a verified stay price", async p => {
    const hotel: Property = { id: p.id, name: p.name, city: p.city, country: p.country };
    const source = `${hotelPage}?${new URLSearchParams({
      lang: "en", codice: p.id, checkin: stay.departureDate,
      checkout: stay.returnDate, pax: "2", children: "0",
    })}`;
    const res = await fetch(source, { redirect: "manual", signal: AbortSignal.timeout(25000) });
    expect(res.status, "source did not answer").toBe(200);
    const html = await res.text();
    expect(html).not.toMatch(/cf-turnstile|<title>Just a moment/i);
    const rate = readRates(html, input, hotel);
    expect(rate, `${p.name} must yield a verified rate`).toBeTruthy();
    expect(rate!.amountEUR).toBeGreaterThan(0);
    expect(rate!.nights).toBe(7);

    const previous = fs.existsSync(STATUS)
      ? ((JSON.parse(fs.readFileSync(STATUS, "utf8")) as { ids?: Result[] }).ids ?? [])
      : [];
    const result: Result = { id: p.id, name: p.name, amountEUR: rate!.amountEUR, nights: rate!.nights, label: rate!.label };
    writeStatus({
      state: "READY",
      checkedAt: new Date().toISOString(),
      pending: ids.map(c => c.id),
      ids: [...previous.filter(x => x.id !== p.id), result],
    });
  }, 90_000);
}
