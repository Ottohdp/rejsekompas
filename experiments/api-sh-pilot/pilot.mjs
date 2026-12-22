/** A deliberately isolated, read-only pilot. No implicit transport, credential or account mutation. */
export const PILOT_MAX_CALLS = 18;
export const PILOT_CASES = Object.freeze([
  Object.freeze({ origin: "CPH", destination: "AGP", city: "Malaga", country: "ES", depart: "2027-03-13", back: "2027-03-20" }),
  Object.freeze({ origin: "CPH", destination: "PMI", city: "Palma", country: "ES", depart: "2027-03-20", back: "2027-03-27" }),
  Object.freeze({ origin: "CPH", destination: "ATH", city: "Athens", country: "GR", depart: "2027-04-10", back: "2027-04-17" }),
]);
const HOST = "https://api.api.sh";
const ROUTES = Object.freeze({
  autocomplete: "/skyscanner/v1/autocomplete",
  flights: "/skyscanner/v1/flights",
  hotels: "/skyscanner/v1/hotels",
});
const date = x => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x) &&
  Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x;
const day = x => typeof x === "string" ? x.slice(0, 10) : "";
const amount = x => typeof x === "number" && Number.isFinite(x) && x > 0;
const arr = x => Array.isArray(x) ? x : [];
const name = x => typeof x === "string" ? x.normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase() : "";
const time = x => typeof x === "string" && Number.isFinite(Date.parse(x)) ? Date.parse(x) : null;

function link(value, category) {
  try {
    const url = new URL(value);
    const prefix = category === "flights" ? "/transport_deeplink/" : "/hotel_deeplink/";
    if (url.protocol === "https:" && !url.username && !url.password &&
      url.hostname === "www.skyscanner.com" && url.pathname.startsWith(prefix)) return url.href;
  } catch { /* Missing or unrecognized seller URL. */ }
  return null;
}

/** Manual billing readback prerequisite, not a substitute for provider-side controls. */
function approved(approval, now) {
  return approval?.freeOnly === true && approval.autoTopup === false && approval.paidBalance === 0 &&
    approval.paymentMethodPresent === false && Number.isInteger(approval.freeRemaining) && approval.freeRemaining >= PILOT_MAX_CALLS &&
    Number.isInteger(approval.dedicatedKeyCap) && approval.dedicatedKeyCap > 0 &&
    approval.dedicatedKeyCap <= PILOT_MAX_CALLS && approval.endpointCostsVerified === true &&
    approval.noOtherConsumers === true && Number.isFinite(approval.checkedAt) &&
    approval.checkedAt <= now && now - approval.checkedAt <= 5 * 60_000;
}

export function inspectFlight(data, target, dates, now) {
  if (data?.origin?.sky !== target.origin || data.destination?.sky !== target.destination ||
      data.date !== dates.depart || data.return_date !== dates.back || data.adults !== 2 ||
      data.market !== "DK" || data.currency !== "DKK" || data.complete !== true ||
      !Array.isArray(data.children) || data.children.length !== 0) return { state: "scope_mismatch" };
  const fetchedAt = time(data.fetched_at);
  if (fetchedAt === null || fetchedAt > now || data.cached !== false || now - fetchedAt > 5 * 60_000) {
    return { state: "stale_or_missing_timestamp" };
  }
  const options = [];
  for (const flight of arr(data.itineraries)) {
    const legs = arr(flight?.legs);
    if (!amount(flight?.price) || legs.length !== 2 ||
        day(legs[0]?.departure) !== dates.depart || day(legs[1]?.departure) !== dates.back ||
        day(legs[0]?.arrival) !== dates.depart || day(legs[1]?.arrival) < dates.back) continue;
    // Airport object details are trimmed in public docs. We only claim exact top-level
    // endpoints/dates; seller must still confirm the actual leg endpoints and group total.
    for (const offer of arr(flight.offers)) {
      const seller = arr(offer?.booking_sites);
      const url = link(offer?.url, "flights");
      if (seller.length !== 1 || typeof seller[0] !== "string" || !seller[0] ||
          !url || offer.price !== flight.price) continue;
      const quotedAt = time(offer.quote_time);
      if (quotedAt === null || quotedAt > fetchedAt || fetchedAt - quotedAt > 60 * 60_000) continue;
      options.push({ state: "indicative", seller: seller[0], observedAmountDKK: offer.price,
        fetchedAt, quotedAt, url, groupPriceVerified: false, actualLegsVerified: false });
    }
  }
  options.sort((a,b) => a.observedAmountDKK - b.observedAmountDKK);
  return options.length ? { state: "seller_check_required", candidate: options[0] } : { state: "no_matching_candidate" };
}

export function inspectHotel(data, entity, dates, now) {
  if (String(data?.entity_id) !== entity || data.checkin !== dates.depart || data.checkout !== dates.back ||
      data.adults !== 2 || data.rooms !== 1 || data.market !== "DK" || data.currency !== "DKK" ||
      data.complete !== true || !Array.isArray(data.children) || data.children.length !== 0) return { state: "scope_mismatch" };
  const fetchedAt = time(data.fetched_at);
  if (fetchedAt === null || fetchedAt > now || data.cached !== false || now - fetchedAt > 5 * 60_000) {
    return { state: "stale_or_missing_timestamp" };
  }
  const options = [];
  for (const hotel of arr(data.hotels)) {
    // Conservative: the request supports total pricing; an unfamiliar response
    // basis is unverified, never multiplied into a whole-stay amount.
    if (!amount(hotel?.price) || hotel.price_type !== "total" || typeof hotel.name !== "string") continue;
    for (const offer of arr(hotel.offers)) {
      const url = link(offer?.url, "hotels");
      if (!url || typeof offer.site !== "string" || !offer.site || offer.price !== hotel.price) continue;
      options.push({ state: "indicative", name: hotel.name, seller: offer.site, observedAmountDKK: offer.price,
        fetchedAt, url, groupPriceVerified: false, taxCoverage: "unverified" });
    }
  }
  options.sort((a,b) => a.observedAmountDKK - b.observedAmountDKK);
  return options.length ? { state: "seller_check_required", candidate: options[0] } : { state: "no_matching_candidate" };
}

export async function runPilot({ apiKey, approval, fetchImpl, now = Date.now, dates: fixtureDates } = {}) {
  const started = now();
  if (typeof apiKey !== "string" || !apiKey.trim() || typeof fetchImpl !== "function" ||
      !approved(approval, started)) return { state: "blocked_free_account_not_verified", calls: 0, creditsReported: 0, cases: [] };
  if (PILOT_CASES.some(target => { const dates = fixtureDates ?? target; return !date(dates.depart) || !date(dates.back) || dates.back <= dates.depart || Date.parse(dates.depart) <= started; })) {
    return { state: "blocked_bad_dates", calls: 0, creditsReported: 0, cases: [] };
  }
  const results = [];
  let calls = 0, creditsReported = 0;
  let creditsUncertain = false;
  async function get(route, params) {
    if (!approved(approval, now())) throw new Error("billing_proof_expired");
    if (calls >= PILOT_MAX_CALLS || calls >= approval.dedicatedKeyCap) throw new Error("budget_exhausted");
    const url = new URL(ROUTES[route], HOST);
    for (const [k,v] of Object.entries(params)) url.searchParams.set(k, String(v));
    url.searchParams.set("fresh", "1");
    url.searchParams.set("raw", "0");
    calls++;
    let response, body;
    try {
      response = await fetchImpl(url, {
        method: "GET",
        headers: { "x-api-key": apiKey, Accept: "application/json" },
        redirect: "error", signal: AbortSignal.timeout(120_000),
      });
      body = await response.json();
    } catch { creditsUncertain = true; throw new Error("transport_or_json_failed"); }
    const header = response.headers.get("x-credits-used");
    const used = body?.credits_used;
    if ((used !== 0 && used !== 1) || (header !== null && header !== String(used))) {
      creditsUncertain = true; throw new Error("credit_contract_unknown");
    }
    creditsReported += used;
    if (!response.ok) throw new Error(`http_${response.status}`);
    if (used !== 1) throw new Error("credit_contract_unknown");
    return body;
  }
  try {
    for (const target of PILOT_CASES) {
      const dates = fixtureDates ?? target;
      // Only a unique country-and-city match can provide the hotel entity.
      const place = await get("autocomplete", { q: target.city, type: "hotel", market: "DK", locale: "en-US" });
      const places = arr(place.places).filter(p => p.type === "city" &&
        name(p.city || p.name) === name(target.city) && p.country_code === target.country &&
        typeof p.entity_id === "string" && /^\d+$/.test(p.entity_id));
      if (places.length !== 1) { results.push({ destination: target.destination, state: "hotel_entity_unverified" }); continue; }
      const entity = places[0].entity_id;
      const rounds = [];
      const record = { destination: target.destination, rounds };
      results.push(record);
      for (let round = 0; round < 2; round++) {
        const flight = await get("flights", { origin: target.origin, destination: target.destination,
          date: dates.depart, return_date: dates.back, adults: 2, cabin: "economy", market: "DK",
          currency: "DKK", locale: "en-US", sort: "cheapest", limit: 10 });
        const hotel = await get("hotels", { q: target.city, entity_id: entity, checkin: dates.depart, checkout: dates.back,
          adults: 2, rooms: 1, market: "DK", currency: "DKK", price_type: "total", sort: "price", limit: 10 });
        rounds.push({ flight: inspectFlight(flight, target, dates, now()), hotel: inspectHotel(hotel, entity, dates, now()) });
      }
    }
  } catch (error) {
    // No retry: a timed out call may have spent a credit. No response payload,
    // secret or provider error body reaches logging or the user-facing result.
    const reason = error instanceof Error && /^(budget_exhausted|billing_proof_expired|transport_or_json_failed|credit_contract_unknown|http_[1-5][0-9]{2})$/.test(error.message) ? error.message : "unknown";
    return { state: "stopped", reason,
      calls, creditsReported, creditsUncertain, cases: results };
  }
  const ready = results.length === 3 && results.every(r => r.rounds?.length === 2 &&
    r.rounds.every(round => round.flight.state === "seller_check_required" && round.hotel.state === "seller_check_required"));
  return { state: ready ? "manual_seller_comparison_required" : "inconclusive",
    calls, creditsReported, creditsUncertain, cases: results };
}
