# Rejsekompas

Dansk prototype til at finde og sammenligne fly + hotel ud fra datoer, budget og rejseønsker. Demoresultater er illustrative og kan ikke bookes.

Appen er bygget med Next.js 14 (App Router), TypeScript, React og Tailwind CSS. Søgningen orkestrerer flere fly- og hoteladaptere med automatisk failover, scorer hvert forslag og viser vejr for destinationen.

---

## Kom i gang

### Forudsætninger
- Node.js 26 (verificeret med 26.13.1)
- npm eller yarn

### Installation og lokal kørsel

```sh
npm ci
npm run dev -- --port 3001
```

Åbn [localhost:3001](http://localhost:3001). Søg fx efter "Phuket" med standarddatoerne. Rejseforslag vises i et galleri med udfoldelige detaljer.

Demoen kræver ingen API-nøgler — alle adaptere uden konfigurerede nøgler springes over, og demodata bruges som sidste fallback.

### Nyttige kommandoer

| Kommando | Beskrivelse |
|----------|-------------|
| `npm run dev` | Start udviklingsserver (port 3001 som default) |
| `npm run build` | Byg til produktion |
| `npm run start` | Start produktionsserver |
| `npm test` | Kør alle vitest-enhedstester |
| `npm run test:integration` | Kør integrationstester |
| `npm run lint` | Kør ESLint |
| `npx tsc --noEmit` | TypeScript type-check |
| `npx playwright test` | Kør E2E-tester (kræver `npx playwright install chromium` først) |

---

## Projektstruktur

```
rejsekompas/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── search/route.ts          # POST: hovedsøgning (fly + hotel)
│   │   │   ├── flight-examples/route.ts # Dev-only: eksempel-flypriser (AirHint)
│   │   │   ├── hotel-example/route.ts   # Dev-only: eksempel-hotelpriser (lisbon-hotel.org)
│   │   │   ├── hotel-rates/route.ts     # Octorate hotel-priser
│   │   │   └── sunset-prices/route.ts   # Sunset-hotel scraping
│   │   ├── pageClient.tsx               # Hovedside: søge-state, API-kald, resultater
│   │   └── travel-layouts.css           # Styling med media queries (900px/680px)
│   ├── components/
│   │   ├── atlas/
│   │   │   ├── DestinationAtlas.tsx     # Rejseatlas med destination-blade
│   │   │   └── leaves.ts                # Destinationer med illustrationer og beskrivelser
│   │   ├── proposal/
│   │   │   ├── ProposalCard.tsx         # Enkelt rejseforslag
│   │   │   ├── ProposalComparison.tsx   # Side-om-side sammenligning
│   │   │   └── SearchSkeleton.tsx       # Loading-skeleton under søgning
│   │   ├── proposals/
│   │   │   └── ProposalsList.tsx        # Resultatliste med sortering
│   │   ├── search/
│   │   │   ├── SearchForm.tsx           # Søgeformular
│   │   │   ├── defaults.ts              # Default søge-værdier
│   │   │   ├── WishesPanel.tsx          # Ønsker (pool, strand, direkte fly)
│   │   │   ├── TravelTypeChips.tsx      # Rejsetype (Strand/sol, City break, osv.)
│   │   │   └── ...                      # Andre søgekomponenter
│   │   └── ui/
│   │       └── ErrorBoundary.tsx        # React error boundary med retry
│   ├── lib/
│   │   ├── adapters/
│   │   │   ├── base.ts                  # Abstrakte adapter-interfaces
│   │   │   ├── failover.ts              # AdapterChain med cooldown/failover
│   │   │   ├── flight/                  # Fly-adaptere (Ktemia, Google Flights, AviationStack, FlightAPI)
│   │   │   └── hotel/                   # Hotel-adaptere (Ktemia, StayAPI, Hotelbeds, Makcorps)
│   │   ├── cache.ts                     # In-memory TTL-cache med disk-persistence (src/data/cache.json)
│   │   ├── config.ts                    # Miljøkonfiguration (API-nøgler)
│   │   ├── scoring.ts                   # Scoring og ranking af rejseforslag
│   │   ├── searchTrips.ts               # Kerne: orkestrerer søgning, scoring, vejr
│   │   ├── weather.ts                   # Open-Meteo vejrintegration
│   │   ├── mockOffers.ts                # Statiske data: destinationer, fly, hoteller
│   │   ├── validation.ts                # Zod-schema for søgeinput
│   │   ├── format.ts                    # Dato-, valuta-, formaterings-hjælpere
│   │   ├── pickKinds.ts                 # Vælger top-match, bedste hotel, billigste
│   │   └── utils.ts                     # Logger, withTimeout, clamp01
│   ├── data/
│   │   ├── googleFlights.json           # Google Flights cache (fra scraper)
│   │   └── cache.json                   # Persistent søge-cache (oprettet ved kørsel)
│   ├── e2e/
│   │   └── search-flow.test.ts          # Playwright E2E-tester
│   ├── public/
│   │   └── atlas/                       # SVG-illustrationer for destinationer
│   └── ...
├── scripts/
│   └── google-flights-scraper.mjs       # Playwright-scraper for Google Flights-priser
├── playwright.config.ts                 # Playwright konfiguration
├── vitest.config.ts                     # Vitest konfiguration
├── THAILAND-PLAN.md                     # Udviklingsplan med agent-tildelinger
├── ANALYSE.md                           # Komplet kodeanalyse (fejl, mangler, QoL)
├── PRODUKTPLAN.md                       # Produktkrav og udviklingsrækkefølge
├── TESTING.md                           # Testrapport
├── LIVEPILOT.md                         # Livepilot-resultater
└── WEBPRISER.md                         # Web-pris analyse
```

---

## Hvordan søgningen virker

1. Brugeren udfylder søgeformularen (destination, datoer, budget, rejsetype, ønsker, osv.)
2. Klienten sender POST til `/api/search` med valideret input (Zod-schema)
3. Serveren (`searchTrips.ts`) behandler søgningen:
   - Filtrerer destinationer baseret på søgequery
   - Prøver fly-adaptere i rækkefølge (Ktemia → Google Flights-cache → AviationStack → FlightAPI → Mock)
   - Prøver hotel-adaptere i rækkefølge (Ktemia → StayAPI → Hotelbeds → Makcorps → Mock)
   - Kombinerer fly + hotel på samme destination + samme datoer
   - Scorer hvert forslag (0-1) baseret på hotelbedømmelse, anmeldelser, pool, strandafstand, direkte fly, rejsetype, sæson, antal stop
   - Henter vejr pr. destination via Open-Meteo (gratis)
   - Returnerer top 5 forslag sorteret efter score
4. Klienten viser resultater med sortering (match/pris/rating) og indlæsningsskeleton

---

## API-endpoints

### POST /api/search

Hovedsøgning. Accepterer JSON med søgeparametrer og returnerer rejseforslag.

**Request body:**
```json
{
  "lang": "da",
  "dateMode": "fixed",
  "departureDate": "2026-12-15",
  "returnDate": "2026-12-22",
  "flexDays": 3,
  "fromAirportCode": "CPH",
  "destinationQuery": "Phuket",
  "destinationId": null,
  "travelersAdults": 2,
  "rooms": 1,
  "budgetBasisFlightHotelDKK": 15000,
  "travelTypes": ["Strand/sol"],
  "wishes": { "pool": true, "nearBeach": false, "directFlight": false },
  "hotelDirectMatchStrict": true
}
```

**Response:**
```json
{
  "status": "ok",
  "proposals": [
    {
      "id": "...",
      "destinationLabel": "Phuket, Thailand",
      "flight": { "airline": "THAI", "direct": true, "priceBasisDKKPerAdult": 6468, ... },
      "hotel": { "name": "...", "rating": 8.5, "priceBasisDKKPerRoom": 1200, ... },
      "totalBasisDKK": 18468,
      "score": 0.87,
      "matchReasons": ["Direkte fly", "Høj hotelbedømmelse", "Pool"],
      "weather": { "temperatureMax": 31, "temperatureMin": 24, "precipitationSum": 12, ... },
      "explanation": "..."
    }
  ],
  "usedAdapters": { ... }
}
```

### Andre endpoints (development-only)

| Endpoint | Beskrivelse | Tilgængelighed |
|----------|-------------|----------------|
| `/api/flight-examples` | Eksempel-flypriser fra AirHint | Kun development (404 i production) |
| `/api/hotel-example` | Eksempel-hotelpriser fra lisbon-hotel.org | Kun development (404 i production) |
| `/api/hotel-rates` | Hotel-priser via Octorate | Eksempel/live |
| `/api/sunset-prices` | Sunset-hotel scraping | Separat flow |

---

## Adaptere og failover

Søgningen prøver adaptere i en fast rækkefølge. Hvis én fejler eller returnerer ingen brugbare priser, går den videre til næste. Demodata bruges altid som sidste fallback.

**Fly-adaptere (rækkefølge):**
1. Ktemia (kræver API-nøgle, kvote opbrugt indtil 1.1.2027)
2. Google Flights-cache (læser fra `src/data/googleFlights.json`, opdateret af scraper)
3. AviationStack (returnerer schedules, ikke priser — filtreres væk)
4. FlightAPI (kræver API-nøgle, kvote opbrugt)
5. Mock (demodata)

**Hotel-adaptere (rækkefølge):**
1. Ktemia (kræver API-nøgle)
2. StayAPI (kræver API-nøgle + hotel-id mapping)
3. Hotelbeds (kræver key + secret)
4. Makcorps (kræver API-nøgle)
5. Mock (demodata)

**Failover-konfiguration:**
- `FALLBACK_COOLDOWN_SECONder` — pausetid før en fejlet adapter prøves igen (default 900s)
- `ADAPTER_ORDER_FLIGHTS` — tilpas rækkefølge for fly-adaptere
- `ADAPTER_ORDER_HOTELS` — tilpas rækkefølge for hotel-adaptere
- `ENABLE_EXPERIMENTAL_TRAVEL_APIS=true` — aktiver eksperimentelle adaptere

---

## Miljøvariabler

Opret `.env.local` i projektroten:

```bash
# Fly API-nøgler
KTEMIA_FLIGHTS_KEY=din_ktemia_nøgle
AVIATIONSTACK_KEY=din_aviationstack_nøgle
FLIGHTAPI_KEY=din_flightapi_nøgle

# Hotel API-nøgler
KTEMIA_HOTELS_KEY=din_ktemia_hotel_nøgle
STAYAPI_KEY=din_stayapi_nøgle
HOTELBEDS_KEY=din_hotelbeds_key
HOTELBEDS_SECRET=din_hotelbeds_secret
MAKORPS_KEY=din_makcorps_nøgle

# Konfiguration
FALLBACK_COOLDOWN_SECONDS=900
ADAPTER_ORDER_FLIGHTS=ktemia,googleflights,aviationstack,flightapi,mock
ADAPTER_ORDER_HOTELS=ktemia,stayapi,hotelbeds,makcorps,mock
ENABLE_EXPERIMENTAL_TRAVEL_APIS=false
```

Ingen af disse er påkrævet for at appen skal virke — demodata bruges når ingen nøgler er konfigureret.

---

## Testning

### Enhedstester (vitest)

```sh
npm test              # Alle 322 tester på 39 filer
npm run test:watch    # Watch-mode
```

### Integrationstester

```sh
npm run test:integration
```

### E2E-tester (Playwright)

```sh
npx playwright install chromium     # Installér browser (én gang)
npx playwright test                 # Kør alle E2E-tester
```

E2E-testen dækker: sideindlæsning, søgeformular, loading-skeleton, atlas-med-Thailand.

### Type-check

```sh
npx tsc --noEmit
```

---

## Cron-jobs (automatiseret)

To cron-jobs kører automatisk (når Hermes er tændt):

| Job | Schedule | Beskrivelse |
|-----|----------|-------------|
| Google Flights daglig scraper | Hver dag kl. 03:00 | Kører `scripts/google-flights-scraper.mjs`, roterer gennem Thailand-destinationer (HKT, BKK, KBV, USM, CNX, HHQ, PTT), opdaterer `src/data/googleFlights.json` |
| Rejsekompas daglig analyse | Hver dag kl. 09:00 | Kører kodeanalyse, opdaterer `THAILAND-PLAN.md`, tildeler opgaver til agenter, committer til GitHub |

---

## Eksisterende dokumentation

| Fil | Indhold |
|-----|---------|
| `PRODUKTPLAN.md` | Produktkrav og udviklingsrækkefølge |
| `ANALYSE.md` | Komplet kodeanalyse (fejl, mangler, QoL, agent-tildelinger) |
| `TESTING.md` | Testrapport |
| `LIVEPILOT.md` | Livepilot-resultater |
| `WEBPRISER.md` | Web-pris analyse |
| `THAILAND-PLAN.md` | Udviklingsplan med Fase 1-5 og agent-tildelinger |

---

## Bidragsvejledning

1. Opret en feature-branch fra `feat/tydeligere-rejsesoegning`
2. Lav dine ændringer
3. Kør `npm test`, `npx tsc --noEmit`, `npm run lint` — alt skal passere
4. Commit med beskrivende besked
5. Push til GitHub og åbn en pull request

Alle ændringer skal have tilsvarende tests og opdateret `THAILAND-PLAN.md`.

---

## Licens

Privat projekt — ingen offentlig licens.

### Optional local Google price reference pilot
Use a restricted free API.SH account and key only in ignored .env.local. Enable APISH_PILOT=true only for a loopback development server. The pilot is off by default and disabled in production; it shows separate indicative Google price references, not verified bookable offers. Explicit search actions are required. No keys belong in Git.
