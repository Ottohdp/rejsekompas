// Google Flights price scraper — rejsekompas.
//
// WHY: every self-serve flight-price API is closed to new developers in 2026
// (Kiwi Tequila invite-only since 2024, Amadeus Self-Service decommissioned
// 17.07.2026, Skyscanner partner-only). Ktemia's free quota is exhausted until
// 1.1.2027. Google Flights is the one free source that still returns real fares.
//
// HOW: a real Chromium via Playwright, because Google Flights is a JS SPA —
// curl gets an empty page. Google's bot-detection flagged this IP after a
// SINGLE successful query, so the script is deliberately conservative:
//   * cache-first: an identical query is never fetched twice
//   * one query per run by default, long sleeps between hops
//   * human-ish pacing and a persistent profile so cookies carry over
//
// Prices are read by PATTERN MATCHING on the page text, not fixed CSS
// selectors — Google changes its markup often, the text format ("6.916 kr.")
// changes rarely.
//
// Usage:
//   node scripts/google-flights-scraper.mjs --to HKT --from CPH \
//        --depart 2027-03-15 --return 2027-03-22 [--force] [--limit 5]
//
// Writes/updates src/data/googleFlights.json.

import { chromium } from "playwright";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA_FILE = join(ROOT, "src", "data", "googleFlights.json");
const PROFILE_DIR = join(ROOT, ".cache", "gfl-profile");

// ---------------------------------------------------------------- helpers

function parseArgs(argv) {
  const a = { from: "CPH", limit: 5 };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === "--force") a.force = true;
    else if (k === "--to") a.to = argv[++i];
    else if (k === "--from") a.from = argv[++i];
    else if (k === "--depart") a.depart = argv[++i];
    else if (k === "--return") a.return = argv[++i];
    else if (k === "--limit") a.limit = Number(argv[++i]);
  }
  if (!a.to || !a.depart || !a.return) {
    console.error("usage: --to HKT --depart YYYY-MM-DD --return YYYY-MM-DD [--from CPH] [--force] [--limit N]");
    process.exit(2);
  }
  return a;
}

function loadStore() {
  if (!existsSync(DATA_FILE)) return { updatedAt: null, queries: {} };
  try {
    return JSON.parse(readFileSync(DATA_FILE, "utf8"));
  } catch {
    return { updatedAt: null, queries: {} };
  }
}

function saveStore(store) {
  mkdirSync(dirname(DATA_FILE), { recursive: true });
  writeFileSync(DATA_FILE, JSON.stringify(store, null, 2) + "\n", "utf8");
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (lo, hi) => lo + Math.random() * (hi - lo);

/**
 * Pull structured offers out of the rendered page text.
 *
 * Google renders each result as a run of short lines ending at the price:
 *
 *   15.05                       <- outbound departure time
 *   –
 *   18.55+1                     <- arrival time (+1 = next day)
 *   Qatar AirwaysIberia         <- operating carrier(s), jammed together
 *   21 timer 50 minutter        <- total outbound duration
 *   CPH–HKT                     <- route (en-dash, not spaces)
 *   1 mellemlanding             <- stops
 *   9 timer 25 minutter DOH     <- first segment + layover airport
 *   741 kg CO2e
 *   -22 % udledning
 *   6.495 kr.                   <- PRICE (our anchor)
 *   returrejse                  <- return block follows
 *
 * We anchor on the price line and read BACKWARDS for route/times/airline.
 * Text-format matching, not CSS selectors: Google rewrites its markup far
 * more often than it rewrites "6.495 kr.".
 */
function parseOffers(text) {
  const offers = [];
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);

  const AIRLINE_RE =
    /\b(Etihad|Finnair|Qatar Airways|Qatar|THAI|Thai Airways|SAS|Norwegian|Emirates|Turkish Airlines|Turkish|KLM|Lufthansa|Air France|Iberia|Malaysia Airlines|Singapore Airlines|Austrian|Swiss|British Airways|China Southern|Air China|Vietnam Airlines|Japan Airlines|ANA|Korean Air|Gulf Air|Oman Air|SriLankan|IndiGo|Air India|Saudia|EgyptAir|Aeroflot|China Airlines|EVA Air|Scoot|AirAsia|Bangkok Airways|Nok Air|Thai Smile|Juneyao Airlines|Shenzhen Airlines|Xiamen Airlines)\b/i;

  for (let i = 0; i < lines.length; i++) {
    const priceMatch = lines[i].match(/^([\d.]+)\s*kr\.?$/i);
    if (!priceMatch) continue;

    const priceDkk = Number(priceMatch[1].replace(/\./g, ""));
    if (!Number.isFinite(priceDkk) || priceDkk <= 0) continue;

    // --- backwards window: everything that describes this outbound leg ---
    const before = lines.slice(Math.max(0, i - 12), i);

    // Route line looks like "CPH–HKT" (en dash) or "CPH-HKT".
    const routeLine = before.find((l) => /^[A-Z]{3}\s*[–—-]\s*[A-Z]{3}$/.test(l));
    const routeMatch = routeLine?.match(/^([A-Z]{3})\s*[–—-]\s*([A-Z]{3})$/);

    // Times: bare "15.05" or "18.55+1" lines, in order.
    const timeLines = before
      .map((l) => l.match(/^(\d{1,2}[.:]\d{2})(\+\d)?$/))
      .filter(Boolean)
      .map((m) => ({ time: m[1], dayOffset: m[2] ?? "" }));

    // Carrier line: contains a known airline name.
    const airlineLine = before.find((l) => AIRLINE_RE.test(l) && !/kr\./i.test(l));
    const airlineMatch = airlineLine?.match(AIRLINE_RE);

    // Stops: "1 mellemlanding" / "direkte".
    const stopLine = before.find((l) => /^\d+\s*mellemlanding/i.test(l) || /direkte/i.test(l));
    const stopMatch = stopLine?.match(/^(\d+)\s*mellemlanding/i);
    const directMatch = !!stopLine && /direkte/i.test(stopLine);

    // First segment duration + layover: "9 timer 25 minutter DOH".
    const segLine = before.find((l) => /\b\d+\s*time[sr]?\b/i.test(l) && /\b[A-Z]{3}\b/.test(l));
    const segDuration = segLine?.match(/(\d+)\s*time[sr]?(?:\s*(\d+)\s*minutter)?/i);
    const segLayover = segLine?.match(/\b([A-Z]{3})\b/);

    // Total outbound duration: "21 timer 50 minutter" (no airport code).
    const totalLine = before.find(
        (l) => /^\d+\s*time[sr]?(?:\s*\d+\s*minutter)?\s*$/i.test(l) && !/\b[A-Z]{3}\b/.test(l)
      );
    const totalDuration = totalLine?.match(/(\d+)\s*time[sr]?(?:\s*(\d+)\s*minutter)?/i);

    const totalMin = totalDuration
      ? Number(totalDuration[1]) * 60 + Number(totalDuration[2] ?? 0)
      : segDuration
        ? Number(segDuration[1]) * 60 + Number(segDuration[2] ?? 0)
        : null;

    offers.push({
      priceDkk,
      departTime: timeLines[0]?.time ?? null,
      arriveTime: timeLines[1]?.time ?? null,
      arriveDayOffset: timeLines[1]?.dayOffset ?? "",
      from: routeMatch?.[1] ?? null,
      to: routeMatch?.[2] ?? null,
      airline: airlineMatch?.[1] ?? null,
      stops: directMatch ? 0 : stopMatch ? Number(stopMatch[1]) : null,
      durationMin: totalMin,
      layovers: segLayover ? [segLayover[1]] : [],
      raw: before.slice(-6).join(" / ") + " | " + lines[i],
    });
  }

  // De-duplicate: Google repeats a price on hover/expanded rows.
  const seen = new Set();
  return offers.filter((o) => {
    const sig = `${o.priceDkk}|${o.airline}|${o.departTime}|${o.from}`;
    if (seen.has(sig)) return false;
    seen.add(sig);
    return true;
  });
}

async function dismissConsent(page) {
  const btn = page.locator("button, div[role=button]", { hasText: /afvis alle/i }).first();
  if (await btn.count()) {
    await btn.click({ timeout: 4000 }).catch(() => {});
    await sleep(3500);
  }
}

// ---------------------------------------------------------------- main

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const queryKey = `${args.from}-${args.to}-${args.depart}-${args.return}`;

  const store = loadStore();
  const cached = store.queries[queryKey];
  if (cached && !args.force) {
    console.log(`cache hit: ${queryKey} (${cached.offers.length} tilbud, hentet ${cached.fetchedAt})`);
    console.log(JSON.stringify(cached.offers.slice(0, args.limit), null, 2));
    return;
  }

  const url =
    "https://www.google.com/travel/flights?q=" +
    encodeURIComponent(
      `Flights to ${args.to} from ${args.from} on ${args.depart} through ${args.return}`
    ) +
    "&curr=DKK&hl=da";

  console.log(`søger: ${args.from} → ${args.to} ${args.depart}..${args.return}`);
  console.log(`url: ${url}`);

  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({
      locale: "da-DK",
      timezoneId: "Europe/Copenhagen",
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      viewport: { width: 1366, height: 900 },
    });
    // Persist the profile so consent + cookies survive between runs.
    try {
      mkdirSync(PROFILE_DIR, { recursive: true });
      const persistent = await chromium.launchPersistentContext(PROFILE_DIR, {
        headless: true,
        locale: "da-DK",
        userAgent:
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        viewport: { width: 1366, height: 900 },
      });
      await context.close();
      return await runInContext(persistent, url, args, queryKey, store);
    } catch {
      return await runInContext(context, url, args, queryKey, store);
    }
  } finally {
    await browser.close().catch(() => {});
  }
}

async function runInContext(context, url, args, queryKey, store) {
  const page = context.pages()[0] ?? (await context.newPage());
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
    await sleep(rand(2500, 4000));

    // Consent wall appears once per fresh profile.
    await dismissConsent(page);
    if (page.url().includes("consent.google.com")) {
      await dismissConsent(page);
    }

    // Wait for result text to appear.
    await page
      .waitForFunction(() => (document.body?.innerText || "").includes("kr."), { timeout: 30000 })
      .catch(() => {});
    await sleep(rand(2000, 3500));

    // Bot wall = Google said no. Surface it loudly instead of caching garbage.
    if (page.url().includes("/sorry/") || page.url().includes("sorry/index")) {
      console.error(`BLOCKED: Google bot-detection (${page.url().slice(0, 90)})`);
      console.error("Vent længere (timer/dage) eller kør fra en anden IP.");
      process.exitCode = 3;
      return;
    }

    const text = await page.evaluate(() => document.body?.innerText ?? "");
    const offers = parseOffers(text);

    if (offers.length === 0) {
      console.error("ingen fundne priser — søgeresultatet muligvis ikke rendret");
      console.error("første 300 tegn:", text.slice(0, 300).replace(/\n+/g, " | "));
      process.exitCode = 4;
      return;
    }

    const entry = {
      from: args.from,
      to: args.to,
      depart: args.depart,
      return: args.return,
      fetchedAt: new Date().toISOString(),
      source: "google-flights",
      offers,
    };
    store.queries[queryKey] = entry;
    store.updatedAt = entry.fetchedAt;
    saveStore(store);

    console.log(`gemt ${offers.length} tilbud → ${DATA_FILE}`);
    console.log(JSON.stringify(offers.slice(0, args.limit), null, 2));
  } finally {
    await context.close().catch(() => {});
  }
}

main().catch((e) => {
  console.error("FEJL:", String(e).slice(0, 300));
  process.exit(1);
});
