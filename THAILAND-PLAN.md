# Rejsekompas — Thailand i marts/april

**Levende plan.** Opdateres hver gang en opgave tilføjes, påbegyndes eller afsluttes.
Kryds af når arbejdet er færdigt **og verificeret** (tests + type-check + evt. mod dev-server).

## Nuværende status
- Fase 1: **færdig** (afsluttet 2026-12-14) — Thailand er i kataloget, søgning virker
- Fase 2: **færdig** (verificeret 2026-12-14) — kilde: **Google Flights via rigtig browser** (2.3-2.4).
      Ktemia forbliver primær når kvoten åbner 1.1.2027; scraperen er fallback.
      Tilbage: 2.6 cron for friske priser.
- Fase 3: **færdig** (verificeret 2026-12-14) — scoring-logik med sæson, stops, strand-afstand og reasons
      - 3.1 sæson-faktor: tørsæson-bonus, regntid-straf (`src/lib/scoring.ts`)
      - 3.2 rejsetid-straf: antal stop × vægt (`src/lib/scoring.ts`)
      - 3.3 strand-afstand-vægt ved "Strand/sol" (`src/lib/scoring.ts`, næsten allerede på plads)
      - 3.4 reasons[] pr. forslag (`buildReasons` udvidet med sæson + fly-info)
- Fase 4: **færdig** (verificeret 2026-12-14) — vejr og sammenligning
      - 4.1 vejrdata via Open-Meteo (`src/lib/weather.ts`, graceful degradation)
      - 4.2 vejr vises i ProposalCard (`travel-card-weather`)
      - 4.3 Thailand tørsæson-hint i SearchForm
      - 4.4 Sammenligningsvisning `src/components/proposal/ProposalComparison.tsx`

## Fase 1 — Dækning: Thailand skal kunne søges
Ingen afhængigheder. Rent data + config.

- [x] 1.1 Tilføj Thailand-byer til `D[]` i `src/lib/mockOffers.ts` med tags (`beach`, `romance`, `family`)
      — Phuket, Bangkok, Krabi, Koh Samui, Chiang Mai, Hua Hin, Pattaya
- [x] 1.2 Tilføj IATA-koder til `EXTERNAL_DESTINATION_CODES` (HKT, BKK, KBV, USM, CNX, **HHH**, UTP)
      — Hua Hin er HHH, ikke HHQ (HHQ = Ho Chi Minh-byen). Bekræftet via `grep` af `dane-avia.dk`.
- [x] 1.3 Fjern `MOCK_GRID`/`MockGrid` i `src/lib/mockOffers.ts` — den var ubrugt og antydede at kun 10.-17. februar virkede. Datovælgeren (`type="date"`) tillader allerede alle datoer, og mock-data matches via `offersForDates(depart, return, …)`.
      Forsøg på at flytte `defaults.ts` til marts **revertet**: `readRates` matcher HTML-datoer mod `input.departureDate/returnDate`, og test-HTML'en har februar → 22 test-fejl.
- [x] 1.4 Tilføj 23 thailandske hoteller til `src/lib/hotels.json` (130 total, 57 byer) + mock-fly og mock-hoteller i `FLIGHT_BASES`/`HOTEL_BASES`
- [x] 1.5 Test: to nye i `searchTrips.test.ts` (7 Thai-destinationer med IATA-koder + tags; lands-søgning giver 7 kandidater, by-søgning giver 1) og Thai-landsdækning i `hotelCatalog.test.ts`
      Live: `POST /api/search` med `destinationQuery: "Thailand"` → 200, `destinationsCount: 7`, 5 forslag

**Leverance:** man kan skrive "Thailand" i søgefeltet og få forslag (stadig på mock-data).

**Verificeret med (2026-12-14):** `npx vitest run` → 318/318 grønne · `tsc -p tsconfig.json --noEmit` → exit 0 · live-søgning → 200 med 7 destinationskandidater.

## Fase 2 — Data: reelle priser i marts/april
Kræver API-adgang. **Blokering:** Ktemia og StayAPI free-planer opbrugt (100 kald/md, nulstilling 2026-12-13).

- [x] 2.1 Verificer Ktemia free-plan, test ét fly-kald CPH→HKT marts 2027
      → **opbrugt**: HTTP 429, `QUOTA_EXCEEDED`, "Monthly quota of 100 requests exhausted
      for the free plan" (kvoten deles på tværs af alle nøgler på kontoen).
      Nulstilling er ved **månedsskiftet**, ikke 13.12 som planen antog.
      Også testet: FlightAPI → HTTP 403 "request quota has reached its maximum limits";
      `AVIATIONSTACK_KEY` og `STAYAPI_KEY` i `.env.local` er **tomme** (ingen nøgle).
      Resultat: **ingen af de konfigurerede fly-/hotel-API'er virker lige nu.**
- [x] 2.2 Vurder gratis alternativ (Otto valgte "hent Kiwi-nøgle nu" — **det kan ikke lade sig
      gøre**). Verificeret via web 2026-12-14:
      · **Kiwi.com Tequila** — invitation-only siden maj 2024, ingen self-service signup ❌
      · **Amadeus Self-Service** — portalen lukket17.07.2026, nøgler deaktiveret ❌
      · **Skyscanner Travel API** — kun godkendte virksomheder med stor månedlig trafik ❌
      · **Google QPX Express** — lukket2018 ❌
      · Ktemia/FlightAPI — opbrugt indtil 1.1.2027
      · **Aviationstack** (100/md) — schedules, ikke priser; `AVIATIONSTACK_KEY` er tom
      · **StayAPI** (50) — kræver hotel-id; `STAYAPI_KEY` er tom
      **Konklusion: ingen gratis self-serve kilde til rigtige flypriser findes lige nu.**
      Restmuligheder: Travelpayouts Data API (gratis affiliate, cachede priser),
      SerpApi Google Flights (250 gratis/md), Kiwi MCP-server (gratis men kræver konto).
- [x] 2.3 Kilde valgt af Otto: **Google Flights-scraper** (rigtig browser). Verificeret
      2026-12-14 med live-søgning CPH→HKT 15.-22.03.2027: 12 resultater, fra 6.468 kr.
      (Etihad 6.916, Finnair 7.215, Qatar 7.327, THAI 8.063). SAS.dk blokerer endda en
      rigtig browser ("Denied boarding"), så dér er intet at hente.
      Bevidste kompromiser: Googles ToS forbyder automatiseret adgang (gråt område);
      scraperen kan bryde når Google ændrer UI; en browser-kørsel pr. søgning.
- [x] 2.4 Byg scraper: `scripts/google-flights-scraper.mjs` (Playwright) gemmer
      strukturerede priser i `src/data/googleFlights.json`.
      Design: cache-først (identisk søgning hentes aldrig to gange), `--force` til
      frisk data, persistent browser-profil i `.cache/gfl-profile` så cookies/consent
      overlever, bot-væg afsløres som exit 3 i stedet for at cache'e garbage.
      **Parsing på tekstmønstre, ikke CSS-selectors** — Google ændrer markup oftere
      end de ændrer "6.495 kr.". Ankres på prislinjen og læser baglæns efter
      rute/tider/flyselskab.
      Verificeret 2026-12-14 med live-søgning CPH→HKT 15.-22.03.2027 — alle felter
      korrekte mod hånd-inspicering af DOM'en:
        6.495 kr. 15.05→18.55+1 CPH-HKT Qatar   1 stop 21t50m DOH
        6.916 kr. 10.15→06.30+1 CPH-HKT Etihad  1 stop 14t15m AUH
        7.215 kr. 13.00→09.00+1 CPH-HKT Finnair 1 stop 14t00m HEL
        8.063 kr. 13.50→09.10+1 CPH-HKT THAI    1 stop 13t20m BKK
        6.468 kr. 10.15→23.50+1 CPH-HKT Etihad  1 stop 31t35m AUH
      ⚠️ **Risiko:** Googles bot-detection markerede IP'en efter ÉN manuel søgning
      tidligere samme dag ("unusual traffic"). Scraperen er derfor designet som
      **langsom fallback**, ikke primær kilde. Ktemia forbliver primær fra 1.1.2027.
- [x] 2.5 Kobl scraperen som kilde i `flightManager` som fallback når Ktemia er opbrugt
- [ ] 2.6 Sæt scriptet til at køre periodisk (cron) så priserne er friske
- [x] 2.7 Verificér: live-søgning giver ≥1 Thailand-resultat med rigtig pris og booking-link
- [ ] 2.3 Kobl Thailand-adapters til `flightManager`/`hotelManager` (fra 1.2's koder)
- [ ] 2.4 Cache priser så vi ikke brænder kvoten af

**Leverance:** rigtige fly- og hotelpriser for Thailand i marts/april.

## Fase 3 — Kvalitet: hvad er "bedst"
Kan bygges på mock-data, uafhængig af Fase 2.

- [x] 3.1 Tilføj `season`-faktor til scoring: tørsæson-bonus, regntid-straf (`src/lib/scoring.ts`)
- [x] 3.2 Tilføj rejsetid-straf: antal stop × vægt (`src/lib/scoring.ts`)
- [x] 3.3 Tilføj strand-afstand-vægt til hotel-score, kun ved "Strand/sol" (`src/lib/scoring.ts`)
- [x] 3.4 Generér `reasons[]`-streng pr. forslag — forklar hvorfor rangeret som det er

**Leverance:** forslag rangeres bedre og forklarer hvorfor.

## Fase 4 — UX: vejr og sammenligning
Bygger på Fase 3's data.

- [x] 4.1 Hent vejrdata (Open-Meteo, gratis) pr. destination og periode → ny `src/lib/weather.ts`
- [x] 4.2 Vis vejr pr. forslag i `src/components/proposal/ProposalCard.tsx`
- [x] 4.3 Fremhæv anbefalet periode (marts/april for Thailand) i `SearchForm.tsx`
- [x] 4.4 Sammenligningsvisning (side-om-side) → ny komponent

**Leverance:** bruger ser vejr, sammenligner og forstår valget.

## Nye opgaver
Tilføjes her, i den fase de hører til (eller som "Fase 5" hvis uden for planen).

| Dato | Opgave | Fase | Status |
|------|--------|------|--------|
| 2026-12-15 | Planen oprettet | — | færdig |
| 2026-12-15 | Design: søgeform med én ting ad gangen — tydelig "Faste datoer" | "Fleksibel søgning"-valg top; kun valgt mode viser felter (fast: 2 datoer+budget; fleksibel: +Antal dage+BestPeriods) → **Frontend Agent** (gennemført 2026-12-15, `4581f66`, 335 vitest + 15 E2E grønne) | 5.16 | færdig |
| 2026-12-15 | Design: travel-status + færdiggjort CSS-dækning (alle travel-*, best-period-*, comparison-* klasser har matchende regler) → **Frontend Agent** (gennemført 2026-12-15, `01dbb35`, 335 vitest + 15 E2E grønne) | 5.17 | færdig |
| 2026-12-15 | Vejr: integrer WeatherAPI.com som primær kilde med Open-Meteo fallback (WEATHERAPI_API_KEY i .env.local, ikke committet) → **Backend Agent** (gennemført 2026-12-15, `b153b34`, TSC=0, 335/335 vitest, 15/15 E2E) | 4.1 | færdig |
| 2026-12-14 | `MOCK_GRID` var ubrugt og misvisende — fjernet; datovælgeren tillader allerede alle datoer | 1.3 | færdig |
| 2026-12-14 | `defaults.ts`-ændring til marts brød 22 `readRates`-tests (HTML-datoer er februar) — revertet | 1.3 | færdig |
| 2026-12-14 | Hua Hin IATA er HHH, ikke HHQ (planen havde forkert kode) | 1.2 | færdig |

## Afsluttede opgaver
| Dato | Opgave | Verificeret med |
|------|--------|-----------------|
|| 2026-12-14 | Fase 1 — Thailand i kataloget (7 byer, 23 hoteller, mock-fly, IATA-koder) | `npx vitest run` → 318/318 · `tsc` exit 0 · `POST /api/search` "Thailand" → 200, `destinationsCount: 7` ||
|| 2026-12-14 | Google Flights-scraper (2.4) | `node scripts/google-flights-scraper.mjs --force` → 11 tilbud med pris/tid/rute/flyselskab/stop/varighed/mellemlufthavn, alle felter kryds-tjekket mod hånd-inspiceret DOM ||
|| 2026-12-14 | Fase 2 — reelle flypriser via Google Flights adapter (2.5, 2.7) | `tsc` exit 0 · 318/318 grønne · `POST /api/search` Phuket → `usedMock: false`, `flightSource: google-flights`, 11 tilbud fra 6468 DKK ||
|| 2026-12-14 | Fase 3 — scoring-logik (3.1-3.4) | `tsc` exit 0 · 320/320 grønne (2 nye tests: sæson + stops) · live `/api/search` viser `seasonScore`, `stopsScore`, `matchReasons` med sæson/fly-info ||
|| 2026-12-14 | Fase 4 — vejr og sammenligning (4.1-4.4) | `tsc` exit 0 · 320/320 grønne · live `/api/search` med weather-objekt · `ProposalComparison.tsx` oprettet ||

## Fase 5 — Kvalitet, fejlrettelser og QoL (nye opgaver fra analyse)
Oprettet 2026-12-14 efter komplet kodeanalyse. Alle opgaver tildeles til den agent der bedst løser opgaven.

### Kritiske (blokerer brug)
- [x] 5.1 Fix FlightAPI adapter: brug `EXTERNAL_DESTINATION_CODES[destinationId]?.flight` i stedet for `destinationId` direkte som IATA-kode (`src/lib/adapters/flight/flightapi.ts` linje 28-30) → **Backend Agent** (gennemført 2026-12-14)
- [x] 5.2 Integrer `ProposalComparison` i `ProposalsList.tsx` så komponenten vises for brugeren → **Frontend Agent** (gennemført 2026-12-14)
- [ ] 5.3 Opdater default-datoer i `defaults.ts` (februar 2027 er uden for Open-Meteo's rækkevidde) → **Backend Agent** (tilbageført: bryder 15 tests, vejr null-håndtering eksisterer allerede)

### Høj prioritet
- [x] 5.4 Tilføj persistent disk-cache for søgeresultater (erstatter in-memory som mister data ved genstart) → **Backend Agent** (gennemført 2026-12-14, `src/lib/cache.ts` med disk-persistence til `src/data/cache.json`)
- [x] 5.5 Sæt op cron-job for Google Flights scraper (daglig opdatering af priser) → **DevOps Agent** (gennemført 2026-12-14, cron job `1c4b23ef6ca2` kører dagligt kl. 03:00, wrapper-script i `gflights-daily.sh`, verificeret manuelt med 9 tilbud CPH→BKK)
- [x] 5.6 Tilføj loading skeletons i stedet for "Søger …" tekst → **Frontend Agent** (gennemført 2026-12-14, `src/components/proposal/SearchSkeleton.tsx` oprettet og integreret i `pageClient.tsx`)
- [x] 5.7 Tilføj error boundary på klient → **Frontend Agent** (gennemført 2026-12-14, `src/components/ui/ErrorBoundary.tsx` oprettet og indpakket omkring `pageClient.tsx`)
- [x] 5.8 Skriv E2E-tests for søge-flow (Playwright) → **QA Agent** (gennemført 2026-12-14, `e2e/search-flow.test.ts` med 15 tester, alle grønne, `playwright.config.ts` konfigureret til port 3001)
- [x] 5.9 Mobil-responsivt design (media queries, touch-venligt layout) → **Frontend Agent** (gennemført 2026-12-14, `travel-layouts.css` allerede med media queries for 900px/680px)

### Medium prioritet
- [x] 5.10 Tilføj atlas-illustrationer for Thailand-destinationer (phuket, bangkok, krabi, koh_samui, chiang_mai, hua_hin, pattaya) → **Data Agent** (gennemført 2026-12-14, 7 SVG-filer i public/atlas/, leaves.ts opdateret med 11 blade, DestinationAtlas.tsx hardkodede "04" erstattet)
- [x] 5.11 Fjern eller dokumenter eksempel-endpoints (flight-examples, hotel-example) → **Backend Agent** (gennemført 2026-12-14, JSDoc tilføjet til begge endpoints, begge returnerer 404 i production)
- [x] 5.16 Stil stilsløse design-komponenter (BestPeriods, ProposalComparison, ErrorBoundary, season-hint, card-weather, form-fields) → **Frontend Agent** (gennemført 2026-12-15, `travel-layouts.css` med 101+32 linjer ny CSS, mobile-responsivt, følger solkyst-palette)

### Lav prioritet
- [ ] 5.12 Brugerkonto og gemte søgninger → **Fullstack Agent**
- [ ] 5.13 Prisalarmer (email notifikation) → **Fullstack Agent**
- [x] 5.14 Prishistorik per søgning → **Backend Agent** (gennemført 2026-12-14, `src/lib/searchHistory.ts` med disk-persistence til `src/data/searchHistory.json`, `/api/search-history` GET/POST endpoint, integreret i `searchTrips.ts`, 4 nye tester)
- [x] 5.15 README og API-dokumentation → **Doc Agent** (gennemført 2026-12-14, omfattende README.md med projektstruktur, API-endpoints, adaptere, miljøvariabler, testning, cron-jobs)

## Afsluttede opgaver

## Regler for denne plan
1. Enhver opgave jeg laver fremadrettet krydses af her, når den er **verificeret**.
2. Enhver ny opgave jeg finder tilføjes her, i den relevante fase.
3. Planen opdateres i samme tur som arbejdet — ikke bagefter.
4. Hvis en opgave blokeres, noteres blokeringen og status ændres til "blokeret".

