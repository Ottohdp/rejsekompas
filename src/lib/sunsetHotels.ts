import { parse, type HTMLElement as El } from "node-html-parser";

// Hotel price scraping on the "sunset" platform (lisbon-hotel.org family).
// Two generations share one backend but expose different markup:
//   "new" — list embeds data-multihotelavail-hotel-id; prices need a rate job per hotel.
//   "old" — list embeds the price inline ("From DKK 5828" / "19701 DKK").
// Both return totals for the whole stay in DKK.

export type SunsetCity = {
  key: string;
  nameDa: string;
  baseUrl: string;
  destId: string;
  version: "new" | "old";
};

export const SUNSET_CITIES: SunsetCity[] = [
  { key: "lisbon", nameDa: "Lissabon", baseUrl: "https://www.lisbon-hotel.org", destId: "18257", version: "new" },
  { key: "verona", nameDa: "Verona", baseUrl: "https://www.verona-hotel.org", destId: "18351", version: "new" },
  { key: "edinburgh", nameDa: "Edinburgh", baseUrl: "https://www.edinburgh-hotel.org", destId: "18086", version: "new" },
  { key: "bucharest", nameDa: "Bukarest", baseUrl: "https://www.bucharest-hotel.org", destId: "18294", version: "old" },
  { key: "hamburg", nameDa: "Hamborg", baseUrl: "https://www.hamburg-hotel.org", destId: "18256", version: "old" },
  { key: "brussels", nameDa: "Bruxelles", baseUrl: "https://www.brussels-hotel.org", destId: "18068", version: "old" },
  { key: "copenhagen", nameDa: "København", baseUrl: "https://www.copenhagen-hotel.org", destId: "18846", version: "old" },
  { key: "budapest", nameDa: "Budapest", baseUrl: "https://www.budapest-hotel.net", destId: "18069", version: "old" },
  { key: "ljubljana", nameDa: "Ljubljana", baseUrl: "https://www.ljubljana-hotel.com", destId: "2983", version: "old" },
];

export type SunsetOffer = {
  hotel: string;
  totalDkk: number;
  nights: number | null;
  url: string | null;
  room?: string;
};

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

function headers(city: SunsetCity, accept: string): Record<string, string> {
  return {
    "user-agent": UA,
    accept,
    "accept-language": "en-US,en;q=0.9",
    "x-requested-with": "XMLHttpRequest",
    referer: `${city.baseUrl}/en/search/`,
  };
}

type CheckItem = { jid: string; hotel_id: string; done?: boolean; html?: string | null };
type CheckJob = { jid?: string; done?: boolean; finished?: string; items?: CheckItem[] };

async function getJson(url: string, city: SunsetCity): Promise<CheckJob | null> {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await fetch(url, { headers: headers(city, "application/json, text/html"), signal: AbortSignal.timeout(20000), cache: "no-store" });
      const t = await r.text();
      if (t && (t[0] === "{" || t[0] === "[")) return JSON.parse(t);
    } catch {
      // retry with backoff
    }
    await sleep(1200 * (attempt + 1));
  }
  return null;
}

async function getHtml(url: string, city: SunsetCity): Promise<string | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, { headers: headers(city, "text/html"), signal: AbortSignal.timeout(20000), cache: "no-store" });
      if (r.ok) return await r.text();
    } catch {
      // retry with backoff
    }
    await sleep(1200 * (attempt + 1));
  }
  return null;
}

// The city availability job; both generations need it before the list carries prices.
async function parentCheck(city: SunsetCity, uuid: string, from: string, to: string, adults: number, children: number): Promise<{ jid?: string } | null> {
  const start = new URLSearchParams({
    page: "search", dest_id: city.destId, lang: "1", t: "1", r: String(Math.random()), ui: uuid,
    dataFrom: from, dataTo: to, guestsAdults: String(adults), guestsChildren: String(children), use: "1",
  });
  let j = await getJson(`${city.baseUrl}/check/?${start}`, city);
  if (!j) return null;
  for (let k = 0; k < 40 && !(j.done && j.finished === "yes"); k++) {
    const poll = new URLSearchParams({ page: "search", jid: String(j.jid), t: "1", r: String(Math.random()), ui: uuid });
    j = await getJson(`${city.baseUrl}/check/?${poll}`, city);
    if (!j) return null;
    if (!j.done) await sleep(1500);
  }
  return j;
}

// --- old generation: prices sit inline in the list markup --------------------

const PRICE = /^(?:From\s*)?(?:DKK\s*([\d ]{2,8})|([\d ]{2,8})\s*DKK)$/i;
const BAD_NAME = /book|show map|more|photos|\bmap\b/i;
const NIGHTS = /(?:price for|pris for) (\d+) (?:nights|nætter)/i;

export function parseOldList(html: string): SunsetOffer[] {
  const start = html.indexOf("js-hotellist-hotels");
  const doc = parse(start >= 0 ? html.slice(start) : html);
  const out: SunsetOffer[] = [];
  const seen = new Set<string>();
  for (const leaf of doc.querySelectorAll("div, span, i, strong, b")) {
    if (leaf.childNodes.length > 3) continue;
    const txt = leaf.structuredText.replace(/\s+/g, " ").trim();
    const m = PRICE.exec(txt);
    if (!m) continue;
    const totalDkk = Number((m[1] || m[2]).replace(/\s/g, ""));
    if (!Number.isFinite(totalDkk) || totalDkk <= 0) continue;
    // Climb until an ancestor carries the booking link that names the hotel.
    let node: El | null = leaf;
    let link: El | null = null;
    let block: El | null = null;
    for (let up = 0; up < 12 && node; up++) {
      const anchors = node.querySelectorAll('a[href*="/en/property/"], a[href*="/property/"], a[href*="?from="]');
      for (const a of anchors) {
        const t = a.structuredText.replace(/\s+/g, " ").trim();
        if (t && !BAD_NAME.test(t)) { link = a; block = node; break; }
      }
      if (link) break;
      node = node.parentNode as El | null;
    }
    if (!link || !block) continue;
    const hotel = link.structuredText.replace(/\s+/g, " ").trim();
    if (!hotel || seen.has(hotel)) continue;
    const nights = NIGHTS.exec(block.structuredText);
    seen.add(hotel);
    out.push({ hotel, totalDkk, nights: nights ? Number(nights[1]) : null, url: link.getAttribute("href") ?? null });
    if (out.length >= 6) break;
  }
  return out;
}

async function fetchOld(city: SunsetCity, uuid: string, from: string, to: string, adults: number, children: number): Promise<SunsetOffer[]> {
  const listParams = () => new URLSearchParams({
    sort: "Rating", order: "DESC", part: "1", s: "1", from, to,
    adults: String(adults), children: String(children), use_avail: "1",
    desid: city.destId, cityID: city.destId, fhid: "0", r: String(Math.random()), ui: uuid,
  });
  let html = await getHtml(`${city.baseUrl}/search/?${listParams()}`, city);
  if (!html) return [];
  if (/js-need-avail/.test(html)) {
    await parentCheck(city, uuid, from, to, adults, children);
    await sleep(1500);
    html = await getHtml(`${city.baseUrl}/search/?${listParams()}`, city);
    if (!html) return [];
  }
  return parseOldList(html);
}

// --- new generation: per-hotel rate jobs ------------------------------------

export function extractNewIds(html: string): string[] {
  return Array.from(html.matchAll(/data-multihotelavail-hotel-id="(\d+)"/g)).map(m => m[1]).slice(0, 6);
}

// Hotel cards in the new generation carry the id next to the booking link.
export function parseNewList(html: string): Record<string, { hotel: string; url: string | null }> {
  const out: Record<string, { hotel: string; url: string | null }> = {};
  const doc = parse(html);
  for (const el of doc.querySelectorAll("[data-multihotelavail-hotel-id]")) {
    const id = el.getAttribute("data-multihotelavail-hotel-id");
    if (!id || out[id]) continue;
    let node: El | null = el;
    for (let up = 0; up < 8 && node; up++) {
      const a = node.querySelector('a[href*="/property/"], a[href^="http"]') ?? node.querySelector("a");
      if (a) {
        const t = a.structuredText.replace(/\s+/g, " ").trim();
        if (t && !BAD_NAME.test(t)) { out[id] = { hotel: t, url: a.getAttribute("href") ?? null }; break; }
      }
      node = node.parentNode as El | null;
    }
  }
  return out;
}

export function parseNewRate(html: string): { room: string; total: string; basis: string | null } | null {
  const doc = parse(html);
  const room = doc.querySelector(".multi-hotel-avail-rates__room-name")?.structuredText.trim();
  const total = doc.querySelector(".multi-hotel-avail-rates__price")?.structuredText.trim();
  if (!room || !total) return null;
  const basis = doc.querySelector(".multi-hotel-avail-rates__text--grey")?.structuredText.trim() ?? null;
  return { room, total, basis };
}

async function fetchNew(city: SunsetCity, uuid: string, from: string, to: string, adults: number, children: number, parentJid: string): Promise<SunsetOffer[]> {
  const list = new URLSearchParams({ sort: "Rating", order: "DESC", part: "1", use_avail: "1", r: String(Math.random()), ui: uuid });
  const html = await getHtml(`${city.baseUrl}/search/?${list}`, city);
  if (!html) return [];
  const ids = extractNewIds(html);
  if (!ids.length) return [];
  const q4 = new URLSearchParams({
    page: "search", use: "1", from, to, adults: String(adults), children: String(children),
    hotel_ids: ids.join(","), lang: "1", t: "2", cnt: "0", multihotelavail: "1",
    parent_jid: parentJid, r: String(Math.random()), ui: uuid,
  });
  const j4 = await getJson(`${city.baseUrl}/check/?${q4}`, city);
  if (!j4) return [];
  let jobs = (j4.items ?? []).map(x => ({ jid: x.jid, id: x.hotel_id }));
  const priced: Array<{ id: string; html: string }> = [];
  for (let k = 0; k < 25 && jobs.length; k++) {
    const q5 = new URLSearchParams({
      page: "search", jid: jobs.map(x => x.jid).join(","), t: "2", multihotelavail: "1",
      multihotelavailwithresult: "1", parent_jid: parentJid, r: String(Math.random()), ui: uuid,
    });
    const j5 = await getJson(`${city.baseUrl}/check/?${q5}`, city);
    for (const it of (j5?.items ?? [])) {
      if (it.done && it.html) { priced.push({ id: it.hotel_id, html: it.html }); jobs = jobs.filter(x => x.jid !== it.jid); }
      else if (it.done) jobs = jobs.filter(x => x.jid !== it.jid);
    }
    if (jobs.length) await sleep(1500);
  }
  const out: SunsetOffer[] = [];
  const names = parseNewList(html);
  for (const p of priced) {
    const rate = parseNewRate(p.html);
    if (!rate) continue;
    const amount = rate.total.match(/([\d ]{2,8})/);
    const totalDkk = amount ? Number(amount[1].replace(/\s/g, "")) : 0;
    const meta = names[p.id];
    const nights = rate.basis ? /(\d+)\s*(?:nights|nætter)/i.exec(rate.basis) : null;
    out.push({
      hotel: meta?.hotel ?? rate.room,
      totalDkk: Number.isFinite(totalDkk) ? totalDkk : 0,
      nights: nights ? Number(nights[1]) : null,
      url: meta?.url ?? null,
      room: meta ? rate.room : undefined,
    });
  }
  return out;
}

export type SunsetStay = { from: string; to: string; adults: number; children: number };

export async function fetchSunsetPrices(city: SunsetCity, stay: SunsetStay): Promise<SunsetOffer[]> {
  const uuid = crypto.randomUUID();
  if (city.version === "old") return fetchOld(city, uuid, stay.from, stay.to, stay.adults, stay.children);
  const parent = await parentCheck(city, uuid, stay.from, stay.to, stay.adults, stay.children);
  if (!parent?.jid) return [];
  return fetchNew(city, uuid, stay.from, stay.to, stay.adults, stay.children, String(parent.jid));
}
