# Rejsekompas — product redesign (25 Dec 2026)

Expert review of the earlier one-page application and official public design/product descriptions; not a user test or competitor analytics. The preceding app presented one search page, an unmounted atlas, ranked proposals, and comparison. Four product views now share one language: Søg, Opdag, Forslag and Gemte. Navigation retains draft; search executes only on explicit submit; results remain visible below the search and may be revisited independently. No production deployment.

- Skyscanner everywhere: explicit all-destinations control and illustrated atlas selection without a network search. https://www.skyscanner.net/flights/advice/skyscanner-everywhere-search-how-to-find-flights-to-anywhere-in-the-world
- Google Flights ranking: visible result count, match/price/rating sort, local filters and reset. https://support.google.com/travel/answer/7664728
- Booking.com reviews and Airbnb amenities: preserve actual rating and review count, require known evidence for strict filters. https://www.booking.com/content/how_we_work.html and https://www.airbnb.com/help/article/479
- Expedia trip planning and Airbnb wishlists: explicit independent saved list; validated local browser data only, prices historic, no booking implication. https://www.expedia.com/why/trip-planning and https://www.airbnb.com/help/article/1236
- Comparison: semantic table, max three, actual known/unknown group costs; never duplicate a hotel action with a flight URL.
- Design system: editorial ivory, deep forest, antique gold accents, serif hierarchy, readable sans body, clear selected/focus states, 44px controls, responsive shell/panels/cards. All 11 approved Art Deco illustrations imported byte-identical from public development commit 0d95962c7ec471b50b29c04b9b329266272c7f57 (corrected three filename references); no competitor graphics copied.
- Flexible periods now describe estimates rather than cheapest confirmed dates. Pilot remains gated, no paid requests, no fabricated rates or bookability.
- Wanderlog's map/itinerary and saved alerts are possible later; no itinerary routing, alerts, full map, booking, account or live price API added without verified data and permission. https://wanderlog.com/plan-a-trip

## Verification
The public candidate retains the earlier public input validation, quote provenance, seller/date/currency checks, and all 11 approved SVGs unchanged. Runtime logs, cached price data and search history are excluded. Unit regression: 447/447 across 48 files; TypeScript, lint and production build succeeded (13/13 static generation); Chromium offline flows: 4 redesign widths, 4 earlier smoke widths and 1 local Google fixture test passed. Network calls were isolated to fixtures; no real provider price or bookability verified.
