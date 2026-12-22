import { test } from "node:test";
import assert from "node:assert/strict";
import { runPilot, PILOT_CASES, PILOT_MAX_CALLS, inspectFlight, inspectHotel } from "./pilot.mjs";
const NOW = Date.parse("2026-12-22T17:00:00Z");
const NOW_ISO = new Date(NOW).toISOString();
const DATES = { depart: "2027-03-16", back: "2027-03-23" };
const approval = { freeOnly: true, autoTopup: false, paidBalance: 0, paymentMethodPresent: false,
  freeRemaining: 18, dedicatedKeyCap: PILOT_MAX_CALLS, endpointCostsVerified: true,
  noOtherConsumers: true, checkedAt: NOW };
const opts = { approval, apiKey: "fixture-not-a-real-key", now: () => NOW, dates: DATES };
const ctl = { cached: false, fetched_at: NOW_ISO, credits_used: 1, market: "DK", currency: "DKK", complete: true, adults: 2, children: [] };
const fdata = code => ({ ...ctl, origin: { sky: "CPH" }, destination: { sky: code },
  date: DATES.depart, return_date: DATES.back, itineraries: [{ price: 1800, legs: [
    { departure: DATES.depart+"T08:00:00", arrival: DATES.depart+"T12:00:00" },
    { departure: DATES.back+"T12:00:00", arrival: DATES.back+"T16:00:00" }],
    offers: [{ booking_sites: ["fixture"], price: 1800, quote_time: NOW_ISO,
      url: "https://www.skyscanner.com/transport_deeplink/fixture" }] }] });
const hdata = entity => ({ ...ctl, entity_id: entity, checkin: DATES.depart, checkout: DATES.back, rooms: 1,
  hotels: [{ name: "Synthetic property", price: 4000, price_type: "total", offers: [
    { site: "fixture-hotel", price: 4000, url: "https://www.skyscanner.com/hotel_deeplink/fixture" }] }] });
function fixtureTransport({ mutate, rejectAt } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: new URL(url), init });
    if (rejectAt === calls.length) throw Error("secret that should not be surfaced");
    const { pathname, searchParams: q } = new URL(url);
    assert.equal(new URL(url).origin, "https://api.api.sh");
    assert.equal(init.method, "GET");
    assert.equal(init.redirect, "error");
    assert.equal(init.headers["x-api-key"], opts.apiKey);
    assert.equal(q.has("api_key"), false);
    assert.equal(q.get("fresh"), "1");
    assert.equal(q.get("raw"), "0");
    let body;
    if (pathname.endsWith("/autocomplete")) {
      const match = PILOT_CASES.find(p => p.city === q.get("q"));
      body = { ...ctl, places: [{ type: "city", city: match.city, country_code: match.country,
        entity_id: String(100 + PILOT_CASES.indexOf(match)) }] };
    } else if (pathname.endsWith("/flights")) {
      assert.equal(q.get("origin"), "CPH");
      assert.equal(q.get("date"), DATES.depart);
      assert.equal(q.get("return_date"), DATES.back);
      assert.equal(q.get("adults"), "2");
      assert.equal(q.get("currency"), "DKK");
      body = fdata(q.get("destination"));
    } else if (pathname.endsWith("/hotels")) {
      assert.equal(q.get("checkin"), DATES.depart);
      assert.equal(q.get("checkout"), DATES.back);
      assert.equal(q.get("price_type"), "total");
      assert.equal(q.get("rooms"), "1");
      assert.equal(q.get("adults"), "2");
      body = hdata(q.get("entity_id"));
    } else throw Error("unexpected route");
    const change = mutate?.(body, pathname, calls.length);
    return change instanceof Response ? change : Response.json(change ?? body, { headers: { "x-credits-used": "1" } });
  };
  return { calls, fetchImpl };
}
test("a missing key, stale/paid/auto-topup billing proof, or absent transport makes zero calls", async () => {
  const t = fixtureTransport();
  for (const config of [
    { apiKey: "" }, { approval: undefined }, { approval: { ...approval, paidBalance: 1 } },
    { approval: { ...approval, paymentMethodPresent: true } }, { approval: { ...approval, autoTopup: true } },
    { approval: { ...approval, checkedAt: NOW - 300001 } }, { approval: { ...approval, freeRemaining: 17 } },
    { approval: { ...approval, noOtherConsumers: false } }, { approval: { ...approval, dedicatedKeyCap: 19 } },
    { fetchImpl: undefined },
  ]) assert.equal((await runPilot({ ...opts, fetchImpl: t.fetchImpl, ...config })).calls, 0);
  assert.equal(t.calls.length, 0);
});
test("three exact routes, with two searches per component, cost 15 calls and remain indicative", async () => {
  const t = fixtureTransport();
  const result = await runPilot({ ...opts, fetchImpl: t.fetchImpl });
  assert.equal(result.state, "manual_seller_comparison_required");
  assert.equal(result.calls, 15);
  assert.equal(result.creditsReported, 15);
  assert.deepEqual(result.cases.map(p => p.destination), ["AGP", "PMI", "ATH"]);
  for (const city of result.cases) {
    assert.equal(city.rounds.length, 2);
    for (const round of city.rounds) {
      assert.equal(round.flight.candidate.groupPriceVerified, false);
      assert.equal(round.hotel.candidate.groupPriceVerified, false);
      assert.equal(round.hotel.candidate.taxCoverage, "unverified");
      assert.equal(round.flight.candidate.actualLegsVerified, false);
    }
  }
  assert.equal(JSON.stringify(result).includes(opts.apiKey), false);
});
test("dedicated cap below budget stops before the next request, no retry", async () => {
  const t = fixtureTransport();
  const result = await runPilot({ ...opts, approval: { ...approval, dedicatedKeyCap: 3 }, fetchImpl: t.fetchImpl });
  assert.equal(result.reason, "budget_exhausted");
  assert.equal(result.calls, 3);
  assert.equal(t.calls.length, 3);
});
test("an uncertain transport failure or 429 stops without retry or revealing raw error", async () => {
  const t = fixtureTransport({ rejectAt: 2 });
  const result = await runPilot({ ...opts, fetchImpl: t.fetchImpl });
  assert.equal(result.reason, "transport_or_json_failed");
  assert.equal(result.calls, 2);
  assert.equal(result.creditsUncertain, true);
  assert.doesNotMatch(JSON.stringify(result), /secret that should/);
  const t2 = fixtureTransport({ mutate: (body, route, call) => call === 2 ?
    Response.json({ credits_used: 0, error: "private raw"}, { status: 429, headers: { "x-credits-used": "0" } }) : body });
  const stopped = await runPilot({ ...opts, fetchImpl: t2.fetchImpl });
  assert.equal(stopped.reason, "http_429");
  assert.equal(stopped.calls, 2);
  assert.doesNotMatch(JSON.stringify(stopped), /private raw/);
});
test("unexpected endpoint credit metadata stops the pilot immediately", async () => {
  const t = fixtureTransport({ mutate: (body, _, call) => call === 1 ? { ...body, credits_used: 2 } : body });
  const result = await runPilot({ ...opts, fetchImpl: t.fetchImpl });
  assert.equal(result.reason, "credit_contract_unknown");
  assert.equal(result.calls, 1);
  assert.equal(result.creditsUncertain, true);
});
test("missing or ambiguous hotel entity is not guessed", async () => {
  const t = fixtureTransport({ mutate: (body, route) => route.endsWith("/autocomplete") ?
    { ...body, places: [...body.places, ...body.places] } : body });
  const result = await runPilot({ ...opts, fetchImpl: t.fetchImpl });
  assert.equal(result.calls, 3);
  assert.equal(result.state, "inconclusive");
  assert.ok(result.cases.every(c => c.state === "hotel_entity_unverified"));
});
test("flight scope, dates, currency, freshness and price/link are strict", () => {
  const target = PILOT_CASES[0];
  const check = body => inspectFlight(body, target, DATES, NOW);
  for (const override of [{ return_date: "2027-03-24" }, { adults: 1 }, { currency: "USD" }, { currency: undefined }, { complete: false }]) {
    assert.equal(check({ ...fdata("AGP"), ...override }).state, "scope_mismatch");
  }
  assert.equal(check(fdata("ATH")).state, "scope_mismatch");
  assert.equal(check({ ...fdata("AGP"), cached: true }).state, "stale_or_missing_timestamp");
  const wrong = fdata("AGP"); wrong.itineraries[0].offers[0].price = 1900;
  assert.equal(check(wrong).state, "no_matching_candidate");
  const overnight = fdata("AGP"); overnight.itineraries[0].legs[0].arrival = "2027-03-17T01:00:00";
  assert.equal(check(overnight).state, "no_matching_candidate");
});
test("hotel price must be an explicit total with matching offer, not a nightly price or generic URL", () => {
  const check = body => inspectHotel(body, "100", DATES, NOW);
  for (const override of [{ rooms: 2 }, { adults: 1 }, { currency: undefined }, { checkout: "2027-03-22" }, { entity_id: "101" }]) {
    assert.equal(check({ ...hdata("100"), ...override }).state, "scope_mismatch");
  }
  const h = hdata("100");
  h.hotels[0].price_type = "per_night";
  assert.equal(check(h).state, "no_matching_candidate");
  h.hotels[0].price_type = "total"; h.hotels[0].offers[0].price = null;
  assert.equal(check(h).state, "no_matching_candidate");
  h.hotels[0].offers[0].price = 4000; h.hotels[0].offers[0].url = "https://www.skyscanner.com/hotels";
  assert.equal(check(h).state, "no_matching_candidate");
});
