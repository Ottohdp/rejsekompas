# Rejsekompas — testrapport

_Dato: 2026-12-03 · Kører på http://localhost:3001 (Next.js 14.2.35) · Formål: fuldføre testen af webappen (Makcorps-integration + brugertest)._

## 1. Testscope & metode
- **Brugertest:** appen åbnet i browser, udfyldt og afsendt søgning som en rigtig bruger.
- **API-test:** `POST /api/search` kaldt direkte med curl.
- **Integrationstest:** Makcorps API kaldt direkte med nøglen fra `.env.local` for at isolere fejlen.
- **Kodegennemgang:** `src/app/api/search/route.ts`, `src/lib/searchTrips.ts`, `src/lib/validation.ts`, `src/components/search/SearchForm.tsx`, `src/app/pageClient.tsx`, `src/lib/adapters/hotel/makcorps.ts`, `src/lib/config.ts`.

## 2. Hvad består (PASS)

| Test | Resultat |
|------|----------|
| App loader (HTTP 200, titel "Rejsekompas") | ✅ |
| Søgeformular vises (afrejselufthavn, destination, datoer, fikse/fleksibel, voksne, værelser, 5 rejsetype-chips, 3 ønsker, budget, Søg) | ✅ |
| Dansk/English sprogskift | ✅ |
| Input-validering (zod) — ugyldigt input afvises | ✅ 400 "Ugyldigt input" |
| API med gyldigt input → 5 rangerede forslag | ✅ status "ok" |
| **Brugertest happy path:** destination "Gran Canaria" → afsend → **5 forslag** rendret med "Bedste samlede match", "Billigste match", pris, match-årsager, bagage/transfer/måltider/afgifter og "Book nu" | ✅ |
| Flight+hotel dataflow med mock-fallback | ✅ |

## 3. Hvad fejler (FAIL)

### 3.1 Makcorps-integrationen virker ikke (hovedårsagen)
**Resultat:** `usedAdapters.hotels = "mock"`. `hotelAdaptersAttempted: ["hotelbeds","makcorps","mock"]` — makcorps kaldes, men returnerer intet, så mocken bruges.

Nøglen **er** gyldig og findes i `.env.local` (længde 24). Årsagerne er to:

**a) Forkert `hotelid`.** Adapteren sender `hotelid=GC` (2-bogstavs-kode fra `EXTERNAL_DESTINATION_CODES`). Makcorps kræver **numeriske hotel-ID'er** (f.eks. `4232686`):
- `hotelid=GC` → `{"message":"Something went wrong 2..."}`
- `hotelid=4232686` → `{"comparison":[[...]]}` (200 OK, rigtige priser)

**b) Forkert svarformat.** Makcorps returnerer en **prissammenligning pr. hotel**:
```json
{"comparison":[[{"vendor1":"Expedia.com","price1":"$2,443","Totalprice1":"$2,296","tax1":null},
                 {"vendor2":"Hotels.com", ...}, ...]]}
```
Adapteren (`makcorps.ts:72`) parser den derimod som en hotelliste:
`data.comparison ?? data.hotels ?? data` og mapper `h.name/h.price/h.rating` — som ikke findes i Makcorps' format. Selv med gyldigt ID ville den give tomme/gale værdier.

**c) Arkitektonisk mismatch (vigtigst).** Makcorps API er **hotel-lookup** (givet hotel-ID → vendor-priser), **ikke destinationssøgning**. Appen søger ud fra destination, så der mangler et kurateret kort `destination → rigtigt Makcorps hotel-ID`. De 4 demo-destinationer (`gran_canaria`, `tenerife`, `lisbon`, `majorca`) har ingen tilknyttede rigtige hotel-ID'er. Uden den mapping kan Makcorps ikke levere data til destinationssøgning overhovedet.

### 3.2 UX: tom rejsetype giver misvisende fejl
Hvis brugeren fravælger **alle** rejsetype-chips, sendes `travelTypes: []` → schema kræver `min(1)` → API 400 → `pageClient.tsx` gør `setProposals([])` for enhver ikke-"ok"-status, og UI'en viser:
> "Data utilgængelige for de valgte datoer i MVP. Prøv venligst datoerne…"

i stedet for "Vælg mindst én rejsetype". Formularen har ingen klientside-validering for det, og 400 fejlen skjules. (Ikke fatal, men vildledende.)

## 4. Anbefalinger
1. **Makcorps** — vælg én retning:
   - **Kurateret mapping:** lav en tabel `destination → numerisk Makcorps hotel-ID` for de 4 destinationer, og skriv parsing om til `comparison`-formatet (vendor → pris/tax). Kræver at nogen finder de rigtige hotel-ID'er.
   - **Anden provider til destinationssøgning:** brug en API der kan søge på destination (Hotelbeds/StayAPI) og brug Makcorps kun som **pris-sammenligning for et specifikt hotel** (givet hotel-ID).
   - **Fjern Makcorps fra destinationssøgning** indtil der findes en mapping, så `usedAdapters` ikke reklamerer for en tom adapter.
2. **UX:** læg en klientside-guard på `travelTypes.length >= 1` (deaktiver "Søg tilbud" eller vis en fejl), og/eller vis API-fejlen i stedet for den generiske "data utilgængelig"-tekst.
3. **Makcorps-adapteren:** fjern de midlertidige `console.log`-debug-linjer (`config.ts`, `makcorps.ts`) når integrationen er færdig.
4. **hotelbeds** kaldes også men returnerer intet (samme `usedAdapters.hotels = "mock"`) — værd at tjekke separat, men er uden for denne test.

## 5. Konklusion
Webappen **fungerer som en helhed**: formular → API → rangering → rendering af 5 forslag består brugertesten. Makcorps-integrationen **består ikke** — den bruger forkerte hotel-ID'er, forkert svarformat, og passer arkitektonisk ikke til destinationssøgning. Indtil det er løst, leverer appen kun mock-tilbud.
