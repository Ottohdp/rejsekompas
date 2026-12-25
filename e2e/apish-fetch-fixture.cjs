// Preload only in the isolated Playwright server; this never calls the real API.
const networkFetch = globalThis.fetch;
const token = 'ChoFixtureHotelBarcelona';
const fetched_at = '2026-12-22T21:08:00Z';

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return networkFetch(input, init);
  if (url.origin !== 'https://api.api.sh') return new Response(null, { status: 503 });
  if (new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined)).get('x-api-key') !== 'e2e-only-fixture-key') {
    return new Response(null, { status: 401 });
  }
  const q = Object.fromEntries(url.searchParams);
  switch (url.pathname) {
    case '/v1/account':
      return Response.json({ success: true, account: { status: 'active', unlimited: false }, plan: null, credits: { total: 1000, free: 1000, plan: 0, payg: 0 } });
    case '/google-flights/v1/search':
      if (q.origin !== 'CPH' || q.destination !== 'BCN' || q.currency !== 'EUR') return new Response(null, { status: 400 });
      return Response.json({ origin: q.origin, destination: q.destination, depart: q.depart, return: q.return, currency: 'EUR', applied_filters: { adults: Number(q.adults) }, fetched_at, cached: false, credits_used: 1,
        flights: [{ airline: 'Fixture Air', price: 459, currency: 'EUR', stops: 0, departure_airport_code: 'CPH', arrival_airport_code: 'BCN', segments: [{ from: 'CPH', to: 'BCN', departure_date: q.depart }] }] });
    case '/google/v1/hotels':
      if (!/Barcelona/i.test(q.q) || q.currency !== 'EUR') return new Response(null, { status: 400 });
      return Response.json({ check_in: q.check_in, check_out: q.check_out, adults: Number(q.adults), currency: 'EUR', fetched_at, cached: false, credits_used: 3,
        count: 1, hotels: [{ name: 'Barcelona Fixture Hotel', price_value: 143, currency: '€', rating: 4.5, reviews: 27, property_token: token, entity_id: token, url: 'https://www.google.com/travel/hotels/entity/ChoFixtureHotelBarcelona' }] });
    case '/google/v1/hotels/reviews':
      if (q.property_token !== token || (q.cursor && q.cursor !== 'FixtureCursor')) return new Response(null, { status: 400 });
      return Response.json({ property_token: token, place: { name: 'Barcelona Fixture Hotel', rating: 4.5, review_count: 27 }, fetched_at, cached: false, credits_used: 1,
        reviews: [{ id: q.cursor ? 'different-review' : 'first-review', rating: q.cursor ? 3 : 5, date: q.cursor ? '2026-11-02' : '2026-12-10', published_at: q.cursor ? '2026-11-02T10:00:00Z' : '2026-12-10T10:00:00Z', text: 'Not for republication', author: { name: 'Private Fixture Name' } }],
        next_cursor: q.cursor ? null : 'FixtureCursor' });
    default:
      return new Response(null, { status: 404 });
  }
};
