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
  { key: "kefalonia", nameDa: "Kefalonia", baseUrl: "https://www.kefalonia-hotel.net", destId: "32248", version: "old" },
  { key: "porec", nameDa: "Porec", baseUrl: "https://www.porec-hotel.com", destId: "27017", version: "old" },
  { key: "elgouna", nameDa: "El Gouna", baseUrl: "https://www.el-gouna-hotel.com", destId: "12251", version: "old" },
  { key: "phuket", nameDa: "Phuket", baseUrl: "https://www.phuket-hotel.org", destId: "18100", version: "old" },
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
  const data = JSON.parse(await readSunset(url, city, "application/json, text/html"));
  if (!data || typeof data !== "object" || Array.isArray(data) || data.error) {
    throw new Error("Invalid Sunset response");
  }
  return data;
}

// All cities share a backend. Keep the route gate active even if a later
// refusal interrupted a partial result that we can still serve from cache.
let blockedUntil = 0;
export function sunsetBlocked() {
  return Date.now() < blockedUntil;
}

function blockSunset(response: Response): never {
  const retry = response.headers.get("retry-after")?.trim() ?? "";
  const until = /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry);
  blockedUntil = Math.max(blockedUntil, Date.now() + 15 * 60000, Number.isFinite(until) ? until : 0);
  throw new Error("Sunset blocked");
}

type Session = SunsetCity & { deadline: number };

async function readSunset(url: string, city: SunsetCity & { deadline?: number }, accept: string): Promise<string> {
  if (sunsetBlocked()) throw new Error("Sunset blocked");
  const remaining = (city.deadline ?? Infinity) - Date.now();
  if (remaining <= 0) throw new Error("Sunset deadline exceeded");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(8000, remaining));
  try {
    const response = await fetch(url, { headers: headers(city, accept), signal: controller.signal, cache: "no-store" });
    if (!response.ok) {
      controller.abort();
      if (response.status === 403 || response.status === 429) blockSunset(response);
      throw new Error(`Sunset HTTP ${response.status}`);
    }
    const text = (await response.text()).trim();
    if (/"bot"\s*:\s*(?:"?1"?|true)|rate limit exceeded|<title>\s*access denied/i.test(text)) blockSunset(response);
    if (!text) throw new Error("Missing Sunset response");
    return text;
  } finally {
    clearTimeout(timer);
  }
}

function getHtml(url: string, city: SunsetCity) {
  return readSunset(url, city, "text/html");
}

// The city availability job; both generations need it before the list carries prices.
async function parentCheck(city: Session, uuid: string, from: string, to: string, adults: number, children: number): Promise<{ jid: string; complete: boolean }> {
  const start = new URLSearchParams({
    page: "search", dest_id: city.destId, lang: "1", t: "1", r: String(Math.random()), ui: uuid,
    dataFrom: from, dataTo: to, guestsAdults: String(adults), guestsChildren: String(children), use: "1",
  });
  let j = await getJson(`${city.baseUrl}/check/?${start}`, city);
  if (!j?.jid) throw new Error("Missing Sunset parent job");
  let jid = String(j.jid);
  // The list can already contain prices while the city job is still pending.
  // Reserve time for that read and any child jobs, rather than waiting a minute.
  const until = Math.min(Date.now() + 12000, city.deadline - 5000);
  while (!(j.done && j.finished === "yes")) {
    if (Date.now() + 1500 > until) return { jid, complete: false };
    await sleep(1500);
    const poll = new URLSearchParams({ page: "search", jid, t: "1", r: String(Math.random()), ui: uuid });
    j = await getJson(`${city.baseUrl}/check/?${poll}`, city);
    if (!j || (!j.jid && j.done == null)) throw new Error("Invalid Sunset parent poll");
    if (j.jid) jid = String(j.jid);
  }
  return { jid, complete: true };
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

async function fetchOld(city: Session, uuid: string, from: string, to: string, adults: number, children: number): Promise<SunsetOffer[]> {
  const listParams = () => new URLSearchParams({
    sort: "Rating", order: "DESC", part: "1", s: "1", from, to,
    adults: String(adults), children: String(children), use_avail: "1",
    desid: city.destId, cityID: city.destId, fhid: "0", r: String(Math.random()), ui: uuid,
  });
  let html = await getHtml(`${city.baseUrl}/search/?${listParams()}`, city);
  let offers = parseOldList(html);
  let complete = true;
  if (!offers.length && html.includes("js-need-avail")) {
    const parent = await parentCheck(city, uuid, from, to, adults, children);
    complete = parent.complete;
    if (Date.now() + 1500 >= city.deadline) throw new Error("Sunset list pending");
    await sleep(1500);
    html = await getHtml(`${city.baseUrl}/search/?${listParams()}`, city);
    offers = parseOldList(html);
  }
  if (!offers.length && (!complete || html.includes("js-need-avail") || !html.includes("js-hotellist-hotels"))) {
    throw new Error("Unavailable Sunset list");
  }
  return offers;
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

async function fetchNew(city: Session, uuid: string, from: string, to: string, adults: number, children: number, parentJid: string, complete: boolean): Promise<SunsetOffer[]> {
  const list = new URLSearchParams({ sort: "Rating", order: "DESC", part: "1", use_avail: "1", r: String(Math.random()), ui: uuid });
  const html = await getHtml(`${city.baseUrl}/search/?${list}`, city);
  const ids = extractNewIds(html);
  if (!ids.length) {
    if (!complete || html.includes("js-need-avail") || !html.includes("js-hotellist-hotels")) {
      throw new Error("Unavailable Sunset list");
    }
    return [];
  }
  const q4 = new URLSearchParams({
    page: "search", use: "1", from, to, adults: String(adults), children: String(children),
    hotel_ids: ids.join(","), lang: "1", t: "2", cnt: "0", multihotelavail: "1",
    parent_jid: parentJid, r: String(Math.random()), ui: uuid,
  });
  const j4 = await getJson(`${city.baseUrl}/check/?${q4}`, city);
  if (!Array.isArray(j4?.items) || (!j4.items.length && !j4.done)) {
    throw new Error("Missing Sunset rate jobs");
  }
  const jobs = new Map<string, string>();
  const priced: Array<{ id: string; html: string }> = [];
  function collect(items: CheckItem[]) {
    for (const item of items) {
      if (!item?.jid) throw new Error("Missing Sunset rate job id");
      const jid = String(item.jid);
      const id = jobs.get(jid);
      if (!id || !item.done) continue;
      if (item.hotel_id != null && String(item.hotel_id) !== id) throw new Error("Mismatched Sunset hotel");
      if (item.html) priced.push({ id, html: item.html });
      jobs.delete(jid);
    }
  }
  for (const item of j4.items) {
    if (!item.jid || !ids.includes(String(item.hotel_id))) throw new Error("Invalid Sunset rate job");
    jobs.set(String(item.jid), String(item.hotel_id));
  }
  collect(j4.items);
  try {
    while (jobs.size) {
      if (Date.now() + 1500 >= city.deadline) throw new Error("Sunset rates pending");
      await sleep(1500);
      const poll = new URLSearchParams({
        page: "search", jid: Array.from(jobs.keys()).join(","), t: "2", multihotelavail: "1",
        multihotelavailwithresult: "1", parent_jid: parentJid, r: String(Math.random()), ui: uuid,
      });
      const result = await getJson(`${city.baseUrl}/check/?${poll}`, city);
      if (!Array.isArray(result?.items)) throw new Error("Invalid Sunset rate poll");
      collect(result.items);
    }
  } catch (error) {
    if (!priced.length) throw error;
  }
  const out: SunsetOffer[] = [];
  const names = parseNewList(html);
  for (const p of priced) {
    const rate = parseNewRate(p.html);
    if (!rate) continue;
    const amount = PRICE.exec(rate.total.replace(/\s+/g, " "));
    if (!amount) continue;
    const totalDkk = Number((amount[1] || amount[2]).replace(/\s/g, ""));
    if (!Number.isFinite(totalDkk) || totalDkk <= 0) continue;
    const meta = names[p.id];
    const nights = rate.basis ? /(\d+)\s*(?:nights|nætter)/i.exec(rate.basis) : null;
    out.push({
      hotel: meta?.hotel ?? rate.room,
      totalDkk,
      nights: nights ? Number(nights[1]) : null,
      url: meta?.url ?? null,
      room: meta ? rate.room : undefined,
    });
  }
  if (!out.length && priced.length) throw new Error("Unreadable Sunset rates");
  return out;
}

export type SunsetStay = { from: string; to: string; adults: number; children: number };

export async function fetchSunsetPrices(city: SunsetCity, stay: SunsetStay): Promise<SunsetOffer[]> {
  const uuid = crypto.randomUUID();
  const session = { ...city, deadline: Date.now() + 25000 };
  if (city.version === "old") return fetchOld(session, uuid, stay.from, stay.to, stay.adults, stay.children);
  const parent = await parentCheck(session, uuid, stay.from, stay.to, stay.adults, stay.children);
  return fetchNew(session, uuid, stay.from, stay.to, stay.adults, stay.children, parent.jid, parent.complete);
}
