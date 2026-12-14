# Rejsekompas — Thailand i marts/april

**Levende plan.** Opdateres hver gang en opgave tilføjes, påbegyndes eller afsluttes.
Kryds af når arbejdet er færdigt **og verificeret** (tests + type-check + evt. mod dev-server).

## Nuværende status
- Fase 1: **færdig** (afsluttet 2026-12-14) — Thailand er i kataloget, søgning virker
- Fase 2: afventer (blokeret af API-kvoter — se Fase 2)
- Fase 3: afventer
- Fase 4: afventer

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

- [ ] 2.1 Verificer at Ktemia free-plan er nulstillet, test ét fly-kald CPH→HKT marts 2027
- [ ] 2.2 Hvis Ktemia ikke rækker: vurdere gratis alternativer (Aviationstack free tier m.fl.)
      → **kræver valg fra Otto** (kan koste penge; Otto vil ikke bruge penge på API-opkald)
- [ ] 2.3 Kobl Thailand-adapters til `flightManager`/`hotelManager` (fra 1.2's koder)
- [ ] 2.4 Cache priser så vi ikke brænder kvoten af

**Leverance:** rigtige fly- og hotelpriser for Thailand i marts/april.

## Fase 3 — Kvalitet: hvad er "bedst"
Kan bygges på mock-data, uafhængig af Fase 2.

- [ ] 3.1 Tilføj `season`-faktor til scoring: tørsæson-bonus, regntid-straf (`src/lib/scoring.ts`)
- [ ] 3.2 Tilføj rejsetid-straf: antal stop × vægt (`src/lib/scoring.ts`)
- [ ] 3.3 Tilføj strand-afstand-vægt til hotel-score, kun ved "Strand/sol" (`src/lib/scoring.ts`)
- [ ] 3.4 Generér `reasons[]`-streng pr. forslag — forklar hvorfor rangeret som det er

**Leverance:** forslag rangeres bedre og forklarer hvorfor.

## Fase 4 — UX: vejr og sammenligning
Bygger på Fase 3's data.

- [ ] 4.1 Hent vejrdata (Open-Meteo, gratis) pr. destination og periode → ny `src/lib/weather.ts`
- [ ] 4.2 Vis vejr pr. forslag i `src/components/proposal/ProposalCard.tsx`
- [ ] 4.3 Fremhæv anbefalet periode (marts/april for Thailand) i `SearchForm.tsx`
- [ ] 4.4 Sammenligningsvisning (side-om-side) → ny komponent

**Leverance:** bruger ser vejr, sammenligner og forstår valget.

## Nye opgaver
Tilføjes her, i den fase de hører til (eller som "Fase 5" hvis uden for planen).

| Dato | Opgave | Fase | Status |
|------|--------|------|--------|
| 2026-12-14 | Planen oprettet | — | færdig |
| 2026-12-14 | `MOCK_GRID` var ubrugt og misvisende — fjernet; datovælgeren tillader allerede alle datoer | 1.3 | færdig |
| 2026-12-14 | `defaults.ts`-ændring til marts brød 22 `readRates`-tests (HTML-datoer er februar) — revertet | 1.3 | færdig |
| 2026-12-14 | Hua Hin IATA er HHH, ikke HHQ (planen havde forkert kode) | 1.2 | færdig |

## Afsluttede opgaver
| Dato | Opgave | Verificeret med |
|------|--------|-----------------|
| 2026-12-14 | Fase 1 — Thailand i kataloget (7 byer, 23 hoteller, mock-fly, IATA-koder) | `npx vitest run` → 318/318 · `tsc` exit 0 · `POST /api/search` "Thailand" → 200, `destinationsCount: 7` |

## Regler for denne plan
1. Enhver opgave jeg laver fremadrettet krydses af her, når den er **verificeret**.
2. Enhver ny opgave jeg finder tilføjes her, i den relevante fase.
3. Planen opdateres i samme tur som arbejdet — ikke bagefter.
4. Hvis en opgave blokeres, noteres blokeringen og status ændres til "blokeret".
