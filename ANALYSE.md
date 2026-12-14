# Rejsekompas — Komplet analyse (backend, database, UI/UX, design)

Dette dokument er en fuld gennemgang af rejsekompas-projektet: hvordan det virker fra forbrugerens perspektiv, alt kode der er i brug, alt kode der ikke er i brug, og hvad der er ved at blive implementeret. Dokumentet indeholder også en liste over fejl, mangler, fremtidige forbedringer og nødvendige opdateringer.

---

## 1. Arkitektur overblik

Rejsekompas er en Next.js-applikation (App Router) med TypeScript på både klient og server. Den hjælper danske forbrugere med at finde fly + hotel til deres næste rejse, med fokus på Thailand og sydeuropæiske destinationer.

### Teknisk stack
- **Framework**: Next.js (App Router), TypeScript
- **Klient**: React, Tailwind CSS (via classNames), vitest + testing-library
- **Server**: Next.js API routes, Node.js fetch
- **Test**: Vitest (320+ tests, alle grønne), type-check via `tsc`
- **Scraper**: Playwright (Google Flights-cache)
- **Cache**: In-memory TTL-cache (mister data ved genstart)

### Databaser
Der er **ingen ekstern database**. Alt data er enten:
- Statiske JSON-objekter i `src/lib/mockOffers.ts` (destinationer, fly, hoteller)
- Midlertidige in-memory caches (500 entries, TTL)
- En cache-fil `src/data/googleFlights.json` (skraber-output)

---

## 2. Forbrugerperspektiv: Hvordan rejsekompas virker

### Trin 1: Brugeren kommer ind på forsiden
`pageClient.tsx` renderer hovedsiden med:
- Brand ("Rejsekompas — Fly + hotel")
- Søgeformular (`SearchForm`)
- Resultat-sektion (`ProposalsList` → `ProposalCard`)

### Trin 2: Brugeren udfylder søgeformularen
Felter i `SearchForm.tsx`:
- Destination (by/land) — frit tekstfelt
- Afrejsedato / Returdato (date-picker)
- Samlet budget (kr.)
- Afrejselufthavn (standard CPH)
- Dato-tilstand: Faste datoer eller Fleksibel ±N dage
- Antal voksne / værelser
- Rejsetype (Strand/sol, City break, All-inclusive, Familie, Romantik)
- Ønsker (Pool, Nær stranden, Direkte fly) — kan gøres til faste krav
- Sprog (Dansk/English)

### Trin 3: Søgningen afsendes
Klienten sender POST til `/api/search` med valideret input (Zod-schema i `validation.ts`).

### Trin 4: Serveren behandler søgningen (`searchTrips.ts`)
1. **Destination-match**: Filtrerer alle destinationer baseret på søgequery
2. **Fly**: Prøver adaptere i rækkefølge (Ktemia → Google Flights-cache → AviationStack → FlightAPI → Mock)
3. **Hotel**: Prøver adaptere i rækkefølge (Ktemia → StayAPI → Hotelbeds → Makcorps → Mock)
4. **Kombination**: Matcher fly + hotel på samme destination + samme datoer
5. **Scoring**: Hver kombination får en score (0-1) baseret på hotelbedømmelse, anmeldelser, pool, strandafstand, direkte fly, rejsetype, sæson, antal stop
6. **Vejr**: Henter vejr pr. destination via Open-Meteo (gratis)
7. **Returnerer**: Top 5 forslag sorteret efter score

### Trin 5: Brugeren ser resultater
- `ProposalsList` viser kort med sortering (match/pris/rating)
- `ProposalCard` viser hotel, pris, datoer, fly, vejr, match-årsager
- `ProposalComparison` (ny komponent, endnu ikke integreret) viser side-om-side sammenligning

---

## 3. Alt kode der er i brug

### Backend-kode (server-side)

| Fil | Formål | Status |
|-----|--------|--------|
| `src/app/api/search/route.ts` | POST endpoint for søgning | ✅ I brug |
| `src/app/api/flight-examples/route.ts` | Eksempel på fly-data | ⚠️ Eksempel |
| `src/app/api/hotel-example/route.ts` | Eksempel på hotel-data | ⚠️ Eksempel |
| `src/app/api/hotel-rates/route.ts` | Hotel-priser via Octorate | ⚠️ Eksempel/live |
| `src/app/api/sunset-prices/route.ts` | Sunset-hotel scraping | ⚠️ Separat flow |
| `src/lib/searchTrips.ts` | Kerne: orkestrerer søgning, scoring, vejr | ✅ I brug |
| `src/lib/scoring.ts` | Scoring og ranking af rejseforslag | ✅ I brug |
| `src/lib/weather.ts` | Open-Meteo vejrintegration | ✅ I brug |
| `src/lib/mockOffers.ts` | Statiske data: destinationer, fly, hoteller | ✅ I brug |
| `src/lib/cache.ts` | In-memory TTL-cache (LRU) | ✅ I brug |
| `src/lib/config.ts` | Miljøkonfiguration (API-nøgler) | ✅ I brug |
| `src/lib/validation.ts` | Zod-schema for søgeinput | ✅ I brug |
| `src/lib/format.ts` | Dato-, valuta-, formaterings-hjælpere | ✅ I brug |
| `src/lib/pickKinds.ts` | Vælger top-match, bedste hotel, billigste | ✅ I brug |
| `src/lib/utils.ts` | Logger, withTimeout, clamp01 | ✅ I brug |
| `src/lib/sunsetHotels.ts` | Scraping af lisbon-hotel.org-familien | ⚠️ Separat flow |

### Adaptere (fly)
| Fil | Formål | Status |
|-----|--------|--------|
| `src/lib/adapters/base.ts` | Abstrakte interfaces | ✅ I brug |
| `src/lib/adapters/failover.ts` | AdapterChain med cooldown, failover | ✅ I brug |
| `src/lib/adapters/flight/manager.ts` | Flight adapter-manager | ✅ I brug |
| `src/lib/adapters/flight/ktemia.ts` | Ktemia API (opbrugt kvote) | ✅ Registreret |
| `src/lib/adapters/flight/googleFlights.ts` | Google Flights-cache-adapter | ✅ I brug |
| `src/lib/adapters/flight/aviationstack.ts` | AviationStack (schedules, ingen priser) | ✅ Registreret |
| `src/lib/adapters/flight/flightapi.ts` | FlightAPI (opbrugt kvote) | ✅ Registreret |

### Adaptere (hotel)
| Fil | Formål | Status |
|-----|--------|--------|
| `src/lib/adapters/hotel/manager.ts` | Hotel adapter-manager | ✅ I brug |
| `src/lib/adapters/hotel/ktemia.ts` | Ktemia hotel API | ✅ Registreret |
| `src/lib/adapters/hotel/stayapi.ts` | StayAPI (kræver hotel-id) | ✅ Registreret |
| `src/lib/adapters/hotel/hotelbeds.ts` | Hotelbeds test-API | ✅ Registreret |
| `src/lib/adapters/hotel/makcorps.ts` | Makcorps hotel-søgning | ✅ Registreret |

### Frontend-kode (klient-side)
| Fil | Formål | Status |
|-----|--------|--------|
| `src/app/pageClient.tsx` | Hovedside, søge-state, API-kald | ✅ I brug |
| `src/components/search/SearchForm.tsx` | Søgeformular | ✅ I brug |
| `src/components/search/defaults.ts` | Default søge-værdier | ✅ I brug |
| `src/components/search/WishesPanel.tsx` | Ønsker-panel | ✅ I brug |
| `src/components/search/TravelTypeChips.tsx` | Rejsetype-chips | ✅ I brug |
| `src/components/search/HotelCatalog.tsx` | Hotel-katalog (sunset) | ⚠️ Separat |
| `src/components/search/LocalPrices.tsx` | Lokale priser (dev) | ⚠️ Dev-only |
| `src/components/search/FlightExamples.tsx` | Fly-eksempler | ⚠️ Eksempel |
| `src/components/search/HotelExample.tsx` | Hotel-eksempel | ⚠️ Eksempel |
| `src/components/search/TripEstimate.tsx` | Rejse-estimat | ⚠️ Eksempel |
| `src/components/search/SunsetPrices.tsx` | Sunset-priser | ⚠️ Separat |
| `src/components/search/HotelCitySelect.tsx` | By-vælger (dev) | ⚠️ Dev-only |
| `src/components/proposals/ProposalsList.tsx` | Resultatliste med sortering | ✅ I brug |
| `src/components/proposal/ProposalCard.tsx` | Enkelt rejseforslag | ✅ I brug |
| `src/components/proposal/ProposalComparison.tsx` | Sammenligning side-om-side | ✅ Oprettet, IKKE integreret |
| `src/components/atlas/leaves.ts` | Atlas-illustrationer (5 destinationer) | ✅ I brug |
| `src/components/atlas/DestinationAtlas.tsx` | Atlas-komponent | ✅ I brug |

### Scripts
| Fil | Formål | Status |
|-----|--------|--------|
| `scripts/google-flights-scraper.mjs` | Playwright-scraper for Google Flights | ✅ I brug |

---

## 4. Alt kode der IKKE er i brug (død kode)

Efter grundig gennemgang er følgende identificeret som potentielt ubrugt:

### Kode der ikke er integreret i hovedflowet
1. **`ProposalComparison.tsx`** — Oprettet i Fase 4, men aldrig kaldt fra `pageClient.tsx` eller `ProposalsList.tsx`. Komponenten eksisterer men vises aldrig.
2. **`src/lib/sunsetHotels.ts`** — Komplekst scraping-modul for lisbon-hotel.org-familien. Eksisterer som separat fil men er ikke koblet ind i `searchTrips.ts`. Kun tilgængelig via `/api/sunset-prices` endpoint.
3. **`src/app/api/flight-examples/route.ts`** — Eksempel-endpoint, ikke del af hovedsøgningen.
4. **`src/app/api/hotel-example/route.ts`** — Eksempel-endpoint.
5. **`src/app/api/hotel-rates/route.ts`** — Octorate-relateret, ikke integreret.

### Komponenter kun i dev-miljø
6. **`HotelCitySelect.tsx`** — Kun renderet når `process.env.NODE_ENV === "development"`.
7. **`LocalPrices.tsx`** — Kun renderet i development.

### Adaptere der aldrig vil lykkes (ingen nøgler konfigureret)
8. **AviationStack** — `AVIATIONSTACK_KEY` er tom. Returnerer schedules, ikke priser. `estPrice = null` → filtreres væk af `isValidItem`.
9. **StayAPI** — `STAYAPI_KEY` er tom. Kræver desuden et hotel-id som vi ikke har mapping til.
10. **Hotelbeds** — Kræver både key og secret, ingen konfigureret.
11. **Makcorps** — `MAKORPS_KEY` ikke konfigureret.
12. **Ktemia** — Kvote opbrugt indtil 1.1.2027.

---

## 5. Alt kode der er ved at blive implementeret

Fase 4 er netop fuldført:
- ✅ `src/lib/weather.ts` — Open-Meteo integration
- ✅ `src/components/proposal/ProposalComparison.tsx` — Sammenligningskomponent (oprettet, ikke integreret)
- ✅ Vejr vises i `ProposalCard.tsx`
- ✅ Thailand tørsæson-hint i `SearchForm.tsx`
- ✅ `lat`/`lon` tilføjet til alle destinationer

---

## 6. Forbrugerperspektiv: Styrker og svagheder

### Styrker
- Hurtig søgning med øjeblikkelige resultater (mock-data)
- Forklaringer på hvorfor hvert match er valgt (`matchReasons`)
- Vejrdata per destination (når API'et har data for datoerne)
- Sortering efter match, pris eller rating
- Budget-overholdelse (filtrerer væk forslag over budget)
- Fleksible datoer (±N dage)
- Failover-kæde: hvis én datakilde fejler, prøves næste

### Svagheder fra brugerens synspunkt
1. **Ingen vejr for fremtidige datoer** — Open-Meteo understøtter kun 2026-09-12 til 2026-12-29. Februar 2027 (default i `defaults.ts`) giver null.
2. **Alle booking-links peger på example.com** — Mock-data har ikke rigtige booking-links. Kun Google Flights adapter har rigtige links (til Google Flights søgning).
3. **ProposalComparison vises ikke** — Komponenten er bygget men aldrig renderet.
4. **Ingen gemte søgninger eller brugerkonto** — Kan ikke gemme favoritter eller genoptage en søgning.
5. **Ingen prisalarmer** — Kan ikke få besked når prisen falder.
6. **Ingen mobil-optimeret visning** — Ingen synlige media queries eller responsive layout-justeringer.
7. **Ingen indlæsnings-animationer** — Kun tekst "Søger …".
8. **Default-datoer er februar 2027** — Uden for vejr-API'ets rækkevidde og langt ude i fremtiden.
9. **Kun 5 destinationer har atlas-illustrationer** — Thailand-destinationer mangler illustrationer.
10. **Ingen pris-historik** — Kan ikke se om prisen er steget eller faldet.

---

## 7. Fejl og mangler (prioriteret)

### Kritiske (blokerer brug)
1. **FlightAPI adapter bruger destinationId som IATA-kode** (`flightapi.ts` linje 28-30): `const destCode = input.destinationId ?? ""` — men `destinationId` er en intern id som "phuket", ikke en IATA-kode som "HKT". Skal bruge `EXTERNAL_DESTINATION_CODES[destinationId]?.flight`.
2. **ProposalComparison er aldrig integreret** — Komponenten eksisterer men vises ikke for brugeren.
3. **Vejr virker ikke for standard-datoer** — `defaults.ts` har februar 2027, Open-Meteo understøtter kun til 2026-12-29.

### Høj prioritet
4. **Ingen persistent cache** — In-memory cache mister alt ved server-genstart. Google Flights-cache-filen er den eneste persistente cache.
5. **Kun mock-data for hoteller** — Alle hotel-booking-links peger på example.com (ikke bookbare).
6. **Google Flights scraper er sårbar** — IP-baseret bot-detection kan blokere scraperen.
7. **Ingen E2E-tests** — Kun enhedstests, ingen test af hele søge-flowet.

### Medium prioritet
8. **Default-datoer bør opdateres** — Februar 2027 er ikke ideelt (ved siden af vejr-API'ets rækkevidde).
9. **Ingen mobilt responsivt design** — ClassNames tyder på Tailwind, men ingen synlige responsive justeringer.
10. **Ingen error boundary** — Klient-side fejl håndteres med simpel try/catch.
11. **Atlas mangler Thailand-illustrationer** — Kun 5 af 12 destinationer har blade.
12. **Sunset scraping er kompleks og ustabil** — `sunsetHotels.ts` er 313 linjer med kompleks parsing.

### Lav prioritet
13. **Eksempel-endpoints** (`flight-examples`, `hotel-example`) — Kan fjernes eller dokumenteres som eksempler.
14. **Dev-komponenter** (`HotelCitySelect`, `LocalPrices`) — Kun i development, kan forblive.
15. **Ingen dokumentation** — Ingen README, ingen API-dokumentation.

---

## 8. Fremtidige implementeringer / Quality of Life forbedringer

### Korte sigt (1-2 uger)
| # | Forbedring | Agent | Prioritet |
|---|-----------|-------|-----------|
| 1 | Fix FlightAPI adapter: brug `EXTERNAL_DESTINATION_CODES` for IATA-kode | Backend | Høj |
| 2 | Integrer `ProposalComparison` i `ProposalsList` eller `pageClient` | Frontend | Høj |
| 3 | Opdater default-datoer til inden for vejr-API'ets rækkevidde (dec 2026) | Backend | Høj |
| 4 | Tilføj persistent disk-cache for søgeresultater | Backend | Høj |
| 5 | Tilføj loading skeleton i stedet for "Søger …" tekst | Frontend | Medium |
| 6 | Tilføj error boundary på klient | Frontend | Medium |
| 7 | Tilføj atlas-illustrationer for Thailand-destinationer | Frontend | Lav |
| 8 | Fjern eller dokumenter eksempel-endpoints | Backend | Lav |

### Mellemsigt (1 måned)
| # | Forbedring | Agent | Prioritet |
|---|-----------|-------|-----------|
| 9 | Cron-job for Google Flights scraper (friske priser dagligt) | DevOps | Høj |
| 10 | Brugerkonto og gemte søgninger | Fullstack | Høj |
| 11 | Prisalarmer (email notifikation) | Fullstack | Høj |
| 12 | Mobil-responsivt design (media queries, touch-venligt) | Frontend | Høj |
| 13 | Prishistorik per søgning | Backend | Medium |
| 14 | E2E-tests (Playwright/Cypress) for søge-flow | QA | Høj |
| 15 | README og API-dokumentation | Doc | Medium |

### Langt sigt (2-3 måneder)
| # | Forbedring | Agent | Prioritet |
|---|-----------|-------|-----------|
| 16 | Ekstern database (PostgreSQL/Supabase) for brugere, gemte søgninger | Backend | Høj |
| 17 | Auth (NextAuth eller lignende) | Backend | Høj |
| 18 | Flere destinationer og hoteller | Data | Medium |
| 19 | Reelt booking-flow (ikke kun links til udbydere) | Fullstack | Høj |
| 20 | AI-assistent til rejseplanlægning | AI/ML | Lav |

---

## 9. Nødvendige opdateringer

### Umiddelbart nødvendige
1. **Fix FlightAPI destinationId-bug** — Ellers vil FlightAPI aldrig returnere resultater
2. **Integrer ProposalComparison** — Ellers er arbejdet spildt
3. **Opdater default-datoer** — Februar 2027 er ude af vejr-API'ets rækkevidde
4. **Sæt op cron for scraper** — Ellers bliver priserne forældede

### På sigt nødvendige
5. **Persistent cache** — Ellers mister alle cachede data ved genstart
6. **Mere testdækning** — Især integrationstests
7. **Dokumentation** — For nye udviklere

---

## 10. Agent-tildelinger i opdateret plan

Baseret på analysen ovenfor, her er hvordan opgaverne bør fordeles:

### Backend Agent (API, adapters, scoring, cache)
- Fix FlightAPI destinationId-bug
- Integrer ProposalComparison i søge-flowet
- Opdater default-datoer
- Sæt op persistent disk-cache
- Fjern/dokumenter eksempel-endpoints
- Sæt op cron for Google Flights scraper
- Tilføj E2E-tests

### Frontend Agent (UI/UX, komponenter, design)
- Integrer ProposalComparison i ProposalsList/pageClient
- Tilføj loading skeletons
- Tilføj error boundary
- Mobil-responsivt design
- Atlas-illustrationer for Thailand
- Forbedre vejr-visning (vis "ingen data" pænere)

### QA Agent (testning)
- Skriv integrationstests for søge-flow
- Skriv E2E-tests med Playwright
- Test vejr-degradation for fremtidige datoer

### DevOps Agent (infrastruktur, cron, deployment)
- Sæt op cron-job for daglig scraper-kørsel
- Konfigurer overvågning af API-kvoter
- Sæt op CI/CD pipeline

### Data Agent (datainhold, destinationer)
- Tilføj flere destinationer
- Tilføj Thailand atlas-illustrationer
- Opdater sæson-profiler

---

## 11. Daglig vedligeholdelsesopgave (cron)

Denne analyse bør køres én gang om dagen (når Hermes er tændt) for at:
1. Tjekke om nye fejl er opstået
2. Opdatere planen med nye opdagelser
3. Tildele opgaver til rette agenter
4. Sikre at alt kode er i brug eller dokumenteret som ubrugt

Dette dokument fungerer som reference for den daglige analyse.
