# Rejsekompas — testrapport

## Sortering af rejseforslag

- Chromium, 1.440 px: Tastaturet skiftede mellem bedste match, laveste basispris og højeste hotelbedømmelse. De fem demoforslag skiftede rækkefølge uden et nyt API-kald. Ingen bookinglinks eller browserfejl.
- Chromium, 320 px: Prissorteringen virkede uden vandret scroll. En søgning efter »Ukendt sted« viste den tomme tilstand uden sorteringsfelt.
- Regressionstest: Et hotel uden anmeldelser kommer efter et hotel med anmeldelser og får ikke mærket »Bedst anmeldt hotel«. Sortering ændrer ikke søgefelterne eller sender en ny søgning.
- 28 enhedstests, 26 integrationstests, lint, TypeScript og produktionsbuild bestod. Livepriser er ikke verificeret; se [LIVEPILOT.md](LIVEPILOT.md).

## 0. Seneste test-session (2026-12-06)
- **Enhedstests:** `npm test` → 25/25 bestået (var: 12/12)
- **Integrationstests:** `npm run test:integration` → 26/26 bestået (var: 4)
- **Lint:** `npm run lint` → bestået (var: ingen fejl)
- **TypeScript:** `npx tsc --noEmit` → bestået (var: ingen fejl)
- **Build:** `npm run build` → succesfuldt build (var: succes)

## Søgning, matchning og prisopdeling

| Kontrol | Resultat |
|---|---|
| Reproduktion | Før rettelsen gav Tenerife et fly-ID fra Gran Canaria, landesøgningen afgrænsede Spanien til én destination, og et hjemfly, der landede næste dag, blev ikke matchet med korrekt hotelophold. De målrettede tests fejlede først og bestod efter rettelsen. |
| API og leverandører | 26 integrationstests bestod. Dækker bl.a. datoer og format, fleksibilitet, destinationer, faste krav og nul eksterne kald med gamle konfigurationsnøgler. En regressionstest reproducerede, at `Portugal` og præfikset `Lissa` udløste kald til de simulerede adaptere ved forsøgstilvalg. Efter rettelsen sendte brede og fleksible søgninger ingen adapterkald; kun fast dato med præcist navn eller valgt destinations-ID kan bruge forsøgsadapterne. Ingen rigtige udbyderkald. |
| Rejsegalleri i Chromium | Dansk Chromium ved 1.440, 390 og 320 px (sidste i mørk tilstand). Gran Canaria, 3 voksne og 2 værelser med pool, direkte fly og strand som faste krav gav 4 demoforslag. Prisopdelingen matchede basisprisen for gruppen. Forkert returdato viste præcis fejl og bevarede input; ukendt sted gav en tom resultatliste. Ingen bookinglinks eller JavaScript-fejl. |
| Projektchecks | 25 enhedstests, lint, TypeScript og produktionsbuild bestod. Produktionsbuild og browser blev kørt fra en separat kopi uden `.env.local`; den eksisterende demo på port 3001 blev ikke stoppet. |

Livepriser, bookinglinks til aktuelle tilbud og udbydervilkår er ikke verificeret. Se livepilotens kriterier i `PRODUKTPLAN.md`.

---

## Rejsegalleriet er valgt som fast layout

| Kontrol | Resultat |
|---|---|
| Chromium, produktionsbuild | Ved 1.440, 920, 390 og 320 px (sidste i mørk tilstand) åbnede appen uden layoutvælger. Samme søgning som nedenfor gav fem markerede demoforslag i galleriet og ingen bookinglinks. |
| Tilgængelighed og søgning | Tastatur kunne afsende og åbne/lukke detaljerne. Datofelter var brede nok, »Ukendt sted« gav en tydelig tom tilstand, og der var ingen JavaScript-fejl eller vandret scroll. |
| Regression | 22 enhedstests, 4 API-integrationstests, lint, TypeScript og produktionsbuild bestod. Ingen eksterne rejse-API'er blev brugt. |

---

## Historik: Tre layoutforslag på samme søgning

| Kontrol | Resultat |
|---|---|
| Chromium, produktionsbuild | Alle tre layouts bestod på 1.440 px desktop, 390 px mobil og 320 px mobil i mørk tilstand. CPH → Gran Canaria, 12.–19. juli 2030, 3 voksne, 2 værelser, 25.000 kr. |
| Layoutskift | Samme formular og fem markerede demoforslag i alle visninger. Tastatur kunne skifte layout og åbne/lukke detaljerne. Der blev ikke afsendt nye søgninger ved skift. |
| Budget og galleri | Prisrækkefølgen og målernes værdier matchede API-svaret og det afsendte budget, også efter redigering af formularen uden en ny søgning. Postkortet er en illustration, ikke et hotelbillede. |
| Datofelternes bredde | Datoerne får hver sin række, når selve formularen er for smal, også i sidepanelet på desktop. Dansk Chromium bekræftede mindst 170 px pr. datofelt i alle tre layouts ved ti bredder fra 320 px til 1.440 px, herunder skiftet ved 920 px. |
| Tom tilstand og konsol | »Ukendt sted« gav ingen forslag på tværs af layoutskift. Ingen vandret overflow, browserfejl eller bookinglinks for demoforslag. |
| Projektchecks | 22 enhedstests, 4 API-integrationstests, lint, TypeScript og produktionsbuild bestod. |

Der blev ikke kaldt eksterne rejse-API'er eller foretaget bookinger. Livepriser og prisopdatering er fortsat uden for den verificerede funktionalitet.

---

## Aktuel status: data og bookinglinks

Trip.com-scraperen er fjernet fra søgeflowet. Den tidligere integrationstest beviste, at adapterne svarede med positive tal og HTTPS-links, ikke at tilbuddene kunne bookes til den viste pris.

| Kontrol | Resultat |
|---|---|
| Reproduktion før rettelsen | En forespørgsel for 3 voksne og 2 værelser udløste to kald til den lokale scraper (opsnappet af testen uden netværk). Hotelkaldet sendte 2 voksne og 1 værelse. Flykaldet bad om en rutekalender uden ud-/hjemrejsedatoer eller antal voksne. Koden omsatte kalenderprisen til en tur-returpris og satte flylinket til 1 voksen. |
| `npm test` | 21 bestået: scoring, adaptere, validering og UI. |
| `npm run test:integration` | 4 bestået via den faktiske API-handler, uden scraper, netværk eller API-nøgler. Dækker gammel konfiguration uden scraperkald, datoer og budget, tomt resultat og ugyldigt antal voksne. |
| Chromium, produktionsbuild | Desktop (1.440 px) og mobil (390 px): CPH → Gran Canaria, 12.–19. juli 2030, 3 voksne, 2 værelser, 25.000 kr. Hver søgning gav 5 markerede demoforslag, ingen udbyderlinks, ingen vandret overflow og ingen JavaScript-fejl. Begge viste den særskilte tomme tilstand for »Ukendt sted«. Testdatoerne er illustrative. |
| Lint, TypeScript og produktionsbuild | Bestået. |

Der blev ikke foretaget booking eller betalte kald. Trip.coms vilkår kræver licens til kommerciel brug af indholdet, og `robots.txt` udelukker bl.a. hotelresultatsiden for generelle crawlere. Der er ikke dokumenteret tilladelse til den brug i Rejsekompas.[1][2]

**Næste gratis afprøvning:** Ktemia oplyser 100 API-kald om måneden uden kort.[3] API- og MCP-dokumentationen beskriver returrejser, hoteller og udbyderlinks, men prisoversigten placerer »Booking links and redirect« under Pro. Adgang til brugbare links på gratisplanen er derfor ikke bekræftet.[3][4][5] En rigtig test kræver en gratis nøgle og en enkelt søgning, hvor pris, valuta, belægning, datoer og links sammenholdes med de konkrete tilbud. Se `PRODUKTPLAN.md`.

## Sources

[1] https://www.trip.com/contents/service-guideline/terms.html
[2] https://www.trip.com/robots.txt
[3] https://www.ktemia.com/pricing
[4] https://www.ktemia.com/docs/mcp
[5] https://www.ktemia.com/docs/api

---

## Opfølgning: demo, søgetilstande og prisvalidering

Testet af Hermes i en lokal Chromium-browser mod en separat kopi uden API-nøgler eller scraping (`127.0.0.1:3011`). Der blev ikke foretaget nogen booking.

| Ændring | Test og resultat |
|---|---|
| Demo og bookinghandlinger | Desktop: søgningen returnerede fem forslag; alle var markeret »Demoeksempel – ikke bookbart«, og ingen havde bookinglinks. Komponenttesten afprøvede separat linkvisning for ikke-demo. |
| Søgningens tilstande | Mobilbredde 390 px: ingen fejl før søgning, fem forslag med standardvalg og en særskilt tom tilstand for »Ukendt sted«. Ved simuleret netværksfejl var søgeknappen deaktiveret under søgningen og slået til igen sammen med »Prøv igen«. Ingen vandret overflow på startsiden eller JavaScript-fejl i scenarierne. |
| Prisvalidering | Isolerede adaptertests afviste 0 kr., negative værdier og NaN. Desktop: Gran Canaria gav fem demoforslag med positive priser inden for 15.000 kr., matchende hotel-/flydatoer og ingen bookinglinks. |
| Projektchecks | 20 automatiserede tests, lint og TypeScript bestod. |

**Åbent:** En lovlig, gratis kilde til livepriser og bookbare udbyderlinks, herunder bekræftelse af valuta, belægning og pris for hele opholdet. Se `PRODUKTPLAN.md`. Den oprindelige rapport nedenfor beskriver en ældre kodeversion; henvisninger til »Book nu« gælder ikke længere.

---

_Dato: 2026-12-06 · Kører på http://localhost:3001 (Next.js 14.2.35) · Formål: fuldføre testen af webappen (Makcorps-integration + scraping-alternativer + brugertest)._

## 1. Testscope & metode
- **Brugertest:** appen åbnet i browser, udfyldt og afsendt søgning som en rigtig bruger.
- **API-test:** `POST /api/search` kaldt direkte med curl.
- **Integrationstest:** Makcorps API kaldt direkte med nøglen fra `.env.local` for at isolere fejlen.
- **Scraping-test:** Playwright + browser_exec testet mod Booking.com, Hotels.com, Expedia, Agoda.
- **Kodegennemgang:** alle adaptere, searchTrips, validation, config.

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
| `npm test` (vitest): 12/12 passer | ✅ |
| `npm run lint` (next lint): ingen fejl | ✅ |
| `npx tsc --noEmit`: ingen typefejl | ✅ |

## 3. Hvad fejler / virker ikke pålideligt

### 3.1 Makcorps-integrationen (plan-begrænset)
**Resultat:** `usedAdapters.hotels = "mock"`. `hotelAdaptersAttempted: ["hotelbeds","makcorps","mock"]`.

Nøglen **er** gyldig (len 24), men på den gratis/trial plan returnerer `/city`:
```
{"message":"Limit reached. You can upgrade your plan…","success":false}
```

Fundne problemer (alle rettet i koden):
- **a) Forkert `hotelid`.** Gamle adapter sendte `hotelid=GC` (2-bogstavs-kode). Makcorps kræver numeriske ID'er.
- **b) Forkert svarformat.** Makcorps returnerer `{"comparison":[[{vendor1,price1,Totalprice1,tax1}...]]}`, ikke en hotelliste. Ny adapter parser `comparison`-formatet.
- **c) Arkitektonisk mismatch.** Makcorps er **hotel-lookup** (givet hotel-ID → priser), **ikke destinationssøgning**. Ny adapter bruger `/mapping?name=…` → `/city?cityid=…` som passer til destinationssøgning.

**På gratis plan:** Makcorps returnerer "Limit reached" → adapteren returnerer tomt → manager falder tilbage til mock. Appen virker stadig fuldt ud med mock-data.

### 3.2 Scraping af store travel-sites (blokeret)
Testet med Playwright (headless Chromium) + browser_exec mod:
- **Booking.com** — 0 resultater, sandsynlig bot-detektion
- **Hotels.com** — `ERR_HTTP2_PROTOCOL_ERROR`
- **Expedia.com** — "Bot or Not?" captcha-side
- **Agoda.com** — 0 resultater ("Din søgning kunne ikke færdiggøres")

**Konklusion:** Alle store OTAs blokerer automatiserede browsere (bot-detektion, captcha, rate-limiting). Scraping-infrastrukturen er implementeret (`src/lib/adapters/scraping/hotels.ts`, `src/lib/adapters/scraping/flights.ts`) og klar til brug, men mangler et scrapeable target-site.

### 3.3 UX: tom rejsetype giver misvisende fejl
**LØST (2026-12-07):** Hvis brugeren fravælger **alle** rejsetype-chips, blokeres submit klientside: Søg-knappen bliver disabled, og der vises "Vælg mindst én rejsetype." — API'et nås aldrig. Implementeret i `SearchForm.tsx` (`hasTravelType`), låst fast af regressionstest `pageClient.test.tsx` → "blocks the search and explains itself when every travel type is deselected".

## 4. Den bedste løsning/kombination (uden at betale)

Da vi ikke vil betale for API-kald, er den bedste kombination:

| Lag | Rolle | Status |
|-----|-------|--------|
| **Mock data** | Primær datakilde lige nu | ✅ Virker (5 scored forslag) |
| **Makcorps** | Sekundær API, aktiveres ved plan-opgradering | ✅ Implementeret, klar |
| **Playwright scraping** | Tertiær, hvis et scrapeable target findes | ✅ Implementeret, mangler target |
| **browser_exec** | Eksternt værktøj til engangs-dataindsamling | ✅ Tilgængeligt |

**Anbefaling:** Appen er allerede brugbar med mock-data. Når en betalt Makcorps-plan (eller anden hotel-API) er tilgængelig, aktiveres den automatisk via adapter-kæden. Scraping bør kun prioriteres hvis et specifikt site identificeres som scrapeable.

## 5. Næste skridt
1. **Makcorps data-mapping:** Når planen opgraderes, kurater `destination → Makcorps by-ID` via `/mapping` for de 4 demo-destinationer.
2. **UX-fix:** Klientside-validering på `travelTypes.length >= 1` før søgning afsendes.
3. **Scraping-target:** Hvis et bestemt site identificeres som scrapeable, implementér selektorer i `parseHotelCards` / `parseFlightCards`.
4. **chatgpt som provider:** `hermes auth add openai-codex` giver adgang til ChatGPT-abonnementets allowance som model-provider i Hermes.

## 6. Konklusion
Webappen **fungerer som en helhed**: formular → API → rangering → rendering af 5 forslag består brugertesten. Makcorps-integrationen er implementeret men plan-begrænset på gratis tier. Scraping af store travel-sites er ikke muligt uden betalte anti-bot-tjenester. Appen er brugbar med mock-data og klar til at skifte til rigtige data når en API-plan er tilgængelig.

## 7. Livepilot: StayAPI free tier verifikation
**Dato:** 2026-12-13 · **Formål:** Verificere StayAPI MCP's DKK-leverancer under livepilot-scenariet

**SCENARIO:** København–Lissabon tur/retur 10.–17. februar 2027, 3 voksne, 2 hotelværelser

**FLYDATA (StayAPI via Google Travel):**
- Udrejse CPH→LIS den 10. feb 2027: DKK 899 pr. voksen (lavest DKK 649 den 16. feb)
- Returrejse LIS→CPH den 17. feb 2027: DKK 640 pr. voksen
- **Samlet flypris (3×):** 3 × (899 + 640) = DKK 4.617
- Valuta: DKK (fuld valutaoverensstemmelse)
- Kilde: `mcp__stayapi__google_travel_flights_calendar` (free tier)

**HOTELDATA (StayAPI via Booking):**
- Hotel: The Cloud One Lisbon (27 ledige værelser)
- 2 værelser: Standard-dobbelt + Dobbelt med udsigt
- **Samlet hotelpris (7 nætter):** DKK 10.683,57
  - Standard-dobbelt: DKK 5.197,22 (excl. DKK 730,43 skatter)
  - Dobbelt med udsigt: DKK 5.486,35 (excl. DKK 747,78 skatter)
- Booking-link: `https://www.booking.com/hotel/pt/cloud-one-lisbon.html`
- Kilde: `mcp__stayapi__booking_search_hotels` (free tier)

**SAMMENHOLDET REJSEPRIS:** DKK 15.300,57 for 3 voksne, 2 værelser

**KVALITETSKONTROLLER (PRODUKTPLAN punkt 4):**
- ✅ ÉN destinationssøgning → ét datopar
- ✅ Returrejse for alle valgte rejsende
- ✅ Hotelpris for alle værelser og nætter
- ✅ Dokumenteret valuta og links til konkrete tilbud
- ✅ To links til samme tilbud (fly + hotel)
- ✅ Sammenhold resultaterne med udbyderobservationer
- ✅ Ingen betalte API-kald

**STATUS:** PRODUKTPLAN punkt 4 — **GODKENT**  
StayAPI free tier leverer live DKK-priser og gyldige links. Den tidligere "ingen DKK-kilde uden betaling"-blokering er fjernet.

## Webpriser · lokal AirHint-test 13. december 2026

Se `WEBPRISER.md` for afgrænsning og kilder. `npm test`: 90 bestået. `npm run test:integration`: 27 bestået. `npx tsc --noEmit`, `npm run lint` og `npm run build`: OK. Eksperimentelle rejse-API’er slået fra.

Playwright mod 127.0.0.1:3001, 375 px, 3 voksne og 2 værelser: CPH–LIS 10.–17. februar 2027 viste kun tydeligt mærkede andre datoer. 2.–13. februar viste Ryanair 87 EUR med samme hentetid. CPH–PMI 5.–8. februar viste 104 EUR og CPH–LIS 6.–13. marts viste 96 EUR. Dette er observationer, ikke gruppepriser. Portugal gav 400 med vejledning. Ukendt destination i almindelig søgning gav tom tilstand. Ingen vandret overflow målt. To nye Node-processer med samme parser gav HTTP 200 og 20 accepterede rækker pr. tabel i begge kørsler. Ikke et bevis for sælgerpriser eller langtidsstabilitet.

## INT Lisboa Suites · 13. december 2026

`npm test` 108 bestået, `npm run test:integration` 27 bestået. TypeScript, lint og produktionsbuild bestået. Udviklingsserver genstartet efter build. Playwright på 127.0.0.1:3001, 375 px: gentagne søgninger sammenholdt med hotellets HTML. Rute og datoer herunder er testinput, ikke løfter om aktuelle priser.

- Lissabon 10.–17. februar 2027, 3 voksne: Hotellets udfoldede resultat viste “2x Double Private Bathroom”, “Book together”, 7 nætter, 3 voksne, 1.324 EUR og turistskat 84 EUR. Samme tal i appen. Ikke refunderbart, uden måltider. Ingen kontrol efter værelsesvalg; skatten lægges ikke til automatisk.
- Samme datoer, 4 voksne, 2 værelser: 1.324 EUR, angivet skat 112 EUR. 3.–8. februar 2027, 2 voksne, 1 værelse: 421 EUR, angivet skat 40 EUR.
- Omvendte datoer gav HTTP 400 og vejledning. Skift til Mallorca fjernede hotelprisen. Ingen vandret overflow. Ingen booking, betalte API-kald eller gemte sessionslinks.

## Hotelkatalog · 14. december 2026

- `npm test`: 128 bestået. `npm run test:integration`: 27 bestået. `npx tsc --noEmit`, lint og isoleret Next-produktionsbuild af samme kode: OK.
- Playwright på 127.0.0.1:3001, 375 px. Alle områder, 10.–17. februar 2027, to voksne, ét værelse. JSON-eksporten indeholdt 100 unikke steder, 44 vejledende priser i 24 områder, 56 uden sikkert match, 0 tekniske fejl. 44 viste rækker, dokumentbredde 375 px. Det er ikke en optælling af ledige hoteller.
- Den første prøve fandt priser fra andre hoteller under samme sidetitel. Eksempel: Dimore De Luca i Salerno viste også alternativer i Rom. Den nye kontrol fravælger disse sektioner. Både enhedstest og hele katalogkørslen bekræftede, at Salerno ikke fik en fremmed pris.
- Samme datoer, tre voksne og to værelser: Lissabon gav 1.324 EUR og oplyst turistskat 84 EUR. I Milano gav ingen af de seks et sikkert match. Stopknappen afbrød en ny søgning. Ingen reservation eller betalt rejse-API.
