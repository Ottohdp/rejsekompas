# Webpriser uden rejse-API · 13. december 2026

## Hotelby og fly + hotel · kun lokal udvikling

Vælg **Faste datoer** og en **Hotelby**. Brug **Hent fly og hotel** til at starte AirHint, Sunset og i Lissabon også INT, når belægningen tillader det. Svarene vises løbende. Billigste overslag gælder kun disse opslag, ikke den separate katalogsøgning. Sunset har et samlet tidsbudget på 25 sekunder og kan vise delresultater. Ved afvisning (403, 429 eller botbesked) holder serverprocessen mindst 15 minutters pause. Du kan også hente hver kilde separat. Klik **Hent priser fra Sunset** for at se fra-priser i DKK for hele opholdet, billigste først. Der søges på 1–30 nætter og 1–6 voksne. Sunset modtager datoer og voksne, men ikke en værelsesfordeling. Derfor tillader formularen kun ét værelse. Kontrollér belægning og afgifter ved kilden. Mangler antallet af nætter, vises kun hotelprisen med en advarsel. Afvigende antal nætter udelades.

Alle ni hotelbyer kan også bruges til lokale flyopslag. Vælg CPH, BLL eller AAL som afgang, dog aldrig samme lufthavn som ankomst. Klik **Hent flypriser fra AirHint** og hent hotelpriser i valgfri rækkefølge. INT-eksemplet gælder kun Lissabon.

Kontrol 14. december 2026 via `/api/flight-examples`: For februar 2027 fandt appen tur/retur-eksempler fra CPH til BRU, BUD, OTP, EDI, HAM, LIS, LJU og VRN samt fra AAL til CPH. Et nyt lokalt opslag med datoerne fra første viste række gav et præcist match i alle ni månedstabeller. Det er ikke en garanti for bestemte datoer, direkte fly eller andre afgangslufthavne. De nye lufthavne ændrer ikke demokataloget.

- **Hent hotelpris fra INT Lisboa Suites** eller **Sammenlign hotelpriser → Lissabon**: Octorate og AirHint er begge i EUR. Det samme sted kan optræde i begge opslag. Hvert overslag omfatter kun ét ophold.
- **Hent priser fra Sunset**: Indtast selv **Din kurs (DKK pr. EUR)**, når både fly og ophold matcher. Uden positiv kurs vises ingen sum i DKK. Kursen bruges kun i browseren.

Overslaget bruger den laveste viste tur/retur-pris på præcis den valgte rute og begge datoer gange antal voksne plus hotelprisen én gang for hele selskabet. AirHint bekræfter ikke, at alle kan flyve til samme pris. Alternative datoer tæller aldrig med. Ændringer i rejseformularen rydder opslagene. Priserne er vejledende og kan ikke bookes samlet. Bagage og skat kan mangle. Opslagene påvirker ikke **Søg rejser**, budgetfiltrering eller rangering.

## Sammenlign hotelpriser · lokal udvikling

I `npm run dev`: vælg faste datoer, 1–4 voksne og 1–2 værelser under **Flere søgevalg**. Åbn **Sammenlign hotelpriser**. Vælg et hotelområde eller **Alle områder** og klik **Hent priser**. Lad fanen være åben. Hotelområdet er et selvstændigt filter, så du også kan vælge byer, der ikke findes i demorejserne. **Stop søgning** eller luk panelet for at stoppe køen. **Gem resultater som JSON** gemmer også manglende match og fejl. Ændringer i rejseformularen nulstiller panelet.

Kataloget i `src/lib/hotels.json` indeholder 107 offentlige overnatningssteder i 50 områder, fordelt på Italien (71), Frankrig (18), Spanien (10), Portugal (1), Marokko (4), Grækenland (2), Saint-Martin (1). Ikke alle steder er klassiske hoteller. Priser vises i EUR for det valgte ophold, uden fly. En række uden pris betyder ikke nødvendigvis udsolgt. Kilden kan have andre datoer, en anden belægning eller en sidestruktur vi ikke kan kontrollere. Skat lægges aldrig automatisk til. Tjek altid afbestilling, måltider og slutpris på kildesiden.

`POST /api/hotel-rates` læser én offentlig Octorate-side pr. opslag. Kun hotel-id'er i kataloget accepteres; ingen eksterne URL'er fra klienten. Ingen viderestilling, login eller booking. Mindst to sekunder mellem nye opslag, ét ad gangen pr. serverproces, 15 minutters cache, højst 150 cacheposter og pause ved blokering eller serverfejl. Funktionen er ikke åben i produktionsbuildet. Offentlig genudgivelse er ikke afklaret.

### Tilføj flere steder

Find et offentligt Octorate-link fra overnatningsstedet. Kontrollér navn, adresse, vilkår og `codice` på siden. Tilføj en unik post med `id` som tekst, `name` fra sidetitlen uden ` - Official Website`, `city` og landekode `country` i JSON-kataloget. Gem aldrig sessioner eller tilbudslinks. Kør `npm test` og kontrollér en søgning mod det udfoldede resultat. Priser fra sektioner med andre overnatningssteder skal afvises, selv når sidens hoved-id er rigtigt. En ny sidevariant kræver en test og en særskilt kontrol, ikke en mere lempelig parser.

### Kandidater til næste udvidelse (ikke med i de 100)

Syv yderligere id'er fra den spanske søgning mangler pristest: `367407` (Mallorca), `551189` (Valencia), `119390` og `758953` (Barcelona), `342390` og `118934` (Sevilla), `107526` (Salamanca). Kontrollér især, om grupper eller søsterhoteller er dubletter. Et bookinglink alene er ikke en verificeret pris.

**Afvist ved pristest (14. december 2026):** `367407` Finca Es Cabàs, `551189` Nanit Valencia, `119390` Casa Consell Group, `118934` Hostel Central Sevilla og `107526` havde ingen egne priser for10.–17. juli 2027 — enten nul egne kort eller kun `.OtherSolution`. `758953` og `342390` havde priser og kom med nedenfor.

## Sol og strand · 7 nye overnatningssteder · 14. december 2026

Kataloget er udvidet fra100 til107 med syv steder valgt for sol og strand. Alle syv er læst levende gennem `readRates` mod den rigtige Octorate-side for 10.–17. juli 2027 (højsæson), 2 voksne, 1 værelse:

| id | Sted | By | Land |
|---|---|---|---|
| `38630` | Danaos | Chania | GR |
| `505522` | Poco Loco Hotel | Chania | GR |
| `291630` | Koho Sxm (Ex Hevea Hotel) | Grand Case | MF |
| `984196` | Miostello Lifestyle Riad Marrakech | Marrakech | MA |
| `699275` | Tra Cielo e Mare | Vieste | IT |
| `758953` | Hostemplo SAGRADA FAMILIA | Barcelona | ES |
| `342390` | CH Apartments Boutique | Sevilla | ES |

Danaos ligger på havfronten ved Nea Chora i Chania, Koho Sxm10 meter fra stranden i Grand Case, Tra Cielo e Mare med havudsigt i Vieste på Apuliens kyst, og Hostemplo ved Sagrada Familia i Barcelona. Miostello er en riad i Marrakech med pool og tagterrasse — sol, men ingen strand. Sevilla og Chania er byer, hvor stranden er en køretur væk.

**Én udvidelse i parseren.** `758953` bruger option-teksten `1 Room/s` i stedet for `1 Room`. `readRates` accepterer nu begge og afviser stadig `1 Bed`, `1 Roomx`, `Rooms`, `2 Room` og `1 Room/s x`. Varianten har sin egen test i `hotelCatalog.test.ts`. Ingen anden kontrol er lempet.

**Afvist:** `868849` 9-Pasquini i Ostia havde nul priser for alle datoer, og alle52 kort lå under `.OtherSolution`. Et bookinglink alene er ikke en verificeret pris.

**Kontrol:** `npm test` (139 tests), `npm run test:live` (7 levende mod Octorate, udeladt fra `npm test`), `npx tsc --noEmit`, `npm run lint`, `npm run build`. Live-testen ligger i `src/lib/hotelRates.live.test.ts` med `vitest.live.config.ts`; `npm run test:sunsetlive` er uændret og dækker sunset-platformen.

## Sol og strand · 4 verificerede byer · 2 ventende · 14. december 2026

En scanning af navne i mønsteret `<by>-hotel.{org,com,net}` fandt seks stranddestinationer ud over de ni byer, som alle har samme `js-hotellist-hotels`-struktur og samme robots.txt (`Allow: /`). Fire af dem er nu verificeret og ligger i `SUNSET_CITIES`; to kan endnu ikke verificeres.

| By | Domæne | dest_id | Status |
|---|---|---|---|
| Kefalonia | kefalonia-hotel.net | 32248 | verificeret — i `SUNSET_CITIES` |
| Porec | porec-hotel.com | 27017 | verificeret — i `SUNSET_CITIES` |
| El Gouna | el-gouna-hotel.com | 12251 | verificeret — i `SUNSET_CITIES` |
| Phuket | phuket-hotel.org | 18100 | verificeret — i `SUNSET_CITIES` |
| Playa del Carmen | playa-del-carmen-hotel.com | 18076 | blokeret — `/check/` svarer `{"bot":1}` |
| Slovenien | slovenia-hotel.com | mangler | ventende — dest_id kunne ikke læses |

De fire verificerede byer (alle `version: "old"`) gav for10.–17. februar 2027, 2 voksne: Kefalonia3.372–5.395 DKK, Porec2.890–15.269, El Gouna1.734–21.339, Phuket6.117–35.308. Hver by blev verificeret i sin egen vitest-proces, så én by der svarer `{"bot":1}` ikke kan forgifte `blockedUntil` for de andre.

**Verifikationskæde.** `src/lib/sunsetBeach.live.test.ts` (udeladt fra `npm test`, køres via `npm run test:sunsetbeach`) læser en pending-liste og tester én by ad gangen. Monitor-scriptet `sunset_beach_monitor.py` (i bot-manager-profilens `scripts/`) kører det og udskriver én deterministisk tilstandslinje (`EMPTY`/`BLOCKED`/`READY`/`PARTIAL`/`FAILED`). En cron-job (`Sunset beach city verifier`, hver12. time) bruger monitor-output som gate: agenten vågner kun når tilstanden skifter, læser de verificerede priser, lægger byen i `SUNSET_CITIES` og de tre spejl-pladser, kører tests og committer. Byer, der skal verificeres, tilføjes til `sunset-beach-pending.json`; byer der kan ikke, ligger under `blocked`.

**Ventende.** Playa del Carmen svarer `{"bot":1}` på `/check/` selv med kontrol-byen klar — dest_id `18076` eller platform-generationen er ikke kompatibel med den nuværende protokol, og det skal verificeres manuelt før den føjes. Slovenien mangler et dest_id.

Vigtigst: **rate-limits på kilden skal respekteres.** Platformen svarer `{"bot":1}` på alle byer efter et burst af kald, også de kendte. Verificér med en levende kørsel, inden nye byer føjes til `SUNSET_CITIES`, og hold paralleliteten lav. En by der ikke giver priser i en levende kørsel, hører ikke hjemme i kataloget.

## Hotelpriser i 13 byer · sunset-platformen · 14. december 2026

`src/lib/sunsetHotels.ts` henter priser fra samme platform som lisbon-hotel.org, udvidet til tretten byer. Kørsel med datoerne 10.–17. februar 2027, 2 voksne, gav priser i alle ni oprindelige byer, og de fire nye sol- og strandbyer er verificeret samme dag:

| By | Kilde | Version | Fundne priser (DKK, hele opholdet) |
|---|---|---|---|
| Lissabon | lisbon-hotel.org | ny | 4.694 – 40.444 |
| Verona | verona-hotel.org | ny | 5.434 – 14.119 |
| Edinburgh | edinburgh-hotel.org | ny | 9.485 – 28.739 |
| Bukarest | bucharest-hotel.org | gammel | 5.299 – 9.104 |
| Hamborg | hamburg-hotel.org | gammel | 3.179 – 19.364 |
| Bruxelles | brussels-hotel.org | gammel | 5.828 – 13.343 |
| København | copenhagen-hotel.org | gammel | 4.094 – 19.701 |
| Budapest | budapest-hotel.net | gammel | 4.432 – 28.179 |
| Ljubljana | ljubljana-hotel.com | gammel | 4.528 – 9.489 |
| Kefalonia | kefalonia-hotel.net | gammel | 3.372 – 5.395 |
| Porec | porec-hotel.com | gammel | 2.890 – 15.269 |
| El Gouna | el-gouna-hotel.com | gammel | 1.734 – 21.339 |
| Phuket | phuket-hotel.org | gammel | 6.117 – 35.308 |

Priserne er totalpriser for hele opholdet i DKK, som kilden selv skriver ("price for 7 nights"). De ændrer sig med datoer, længde og antal gæster — verificeret mod tre forskellige parametre. Prisen er ikke pr. nat, og skat er ikke lagt til.

Platformen har to generationer. Den **nye** (Lissabon, Verona, Edinburgh) skjuler hotel-id'er i listen (`data-multihotelavail-hotel-id`) og kræver et pristjek-job pr. hotel. Den **gamle** (de seks øvrige) har prisen lige i listen (`From DKK 5828` / `19701 DKK`), men listen viser først priser efter at byens tilgængeligheds-job er kørt — ellers svarer den med `js-need-avail`. Begge veje kræver samme `ui`-session fra start til slut, og den gamle generation skal have dato-parametrene med i selve liste-kaldet.

`POST /api/sunset-prices` (kun i development) tager samme krop som `/api/hotel-rates` plus `cityKey` fra `SUNSET_CITIES`. Læsninger køres ét ad gangen med 4 sekunders mellemrum, 30 minutters cache, højest 60 cacheposter og 429 ved travlhed. Byer udenfor listen afvises med 400.

Kontroller: `npm test` (178 tests, parseren testes på uklip fra begge generationer), `npm run test:sunsetlive` (4 levende mod den rigtige platform, udeladt fra `npm test`), `npm run test:sunsetbeach` (verificerer nye sol- og strandbyer fra pending-listen, udelagt fra `npm test`). Platformen tillader almindelig fetch med browser-headers; Playwright bliver mødt med 429, og omkring 30 hurtige kald i træk begynder at give tomme svar.

## Hvad kan bruges?

**AirHint som lokal prisreference for fly, ikke som bookingmotor.** Start `npm run dev`, angiv Lissabon eller Mallorca, faste datoer og CPH. Klik på **Hent flypriser fra AirHint** under budgetteksten. Det er en selvstændig handling, ikke knappen Søg rejser. Kilden modtager kun lufthavnskoder og afrejsemåned. Ingen nøgler, eksterne rejse-API’er eller modelkald i funktionen.

## Prioritering og test

Før test: direkte sælger, pakkerejse, søgemaskine og til sidst pristabel. Efter test vægtes gentagelig adgang, præcise datoer, prisomfang og anvendelsesvilkår højere end antallet af resultater.

1. **AirHint, HTML fra Node.** Tre tabeller med rute, ud- og hjemrejsedato, selskab og EUR. Hver af de tre gav data i appen og i to yderligere kørsler uden app-cache, 20 validerede rækker pr. tabel i hver af de to kontrolkørsler. Playwright mod selve kilden gav derimod sikkerhedskontrol. Ingen løsning af kontrol, ingen proxy eller forsøg på at åbne bookingen.[44][45][46]
2. **Rejsespejder, browser.** Fly + hotel, datoer og værelsesfordeling fremgår af formularen. Testen beviser ikke, at en pris for to værelser kan aflæses. Ikke integreret.[19]
3. **Aviasales, browser.** Direkte søgning gav CPH, LIS, 10. og 17. februar og tre passagerer, men stadig kun ventetekst efter ca. 20 sekunder. Personlig, ikke-kommerciel brug. Forsiden var ikke bevis på en fungerende scraper.[25][33]
4. **AZair, almindelig søgeformular.** Ingen flydata for to forsøg i januar og februar. Det betyder ikke, at ruten er udsolgt.[38]
5. **Google Flights og Hotels.** En almindelig tekstforespørgsel landede på forsiden. En struktureret flysøgning gav datoerne, men kun én voksen. Projektet fast-flights er et relevant Python-spor; det blev ikke installeret. Google frabeder sig crawling på de relevante søgeruter, så ingen integration.[9][37]
6. **TAP og Norwegian.** TAP viste en DKK-fra-pris for måneden, men vilkårene udelukker automatiseret udtræk. Norwegian gav HTTP 403. Begge fravalgt.[13][29][34]

**Hvorfor kontrollere flere felter?** Brugere på Reddit beskriver prisvariation mellem kald og hotelpriser for standarddatoer eller én nat. Det er erfaringer, ikke dokumentation for vores konkrete rute.[3][6]

## Hotelpriser i Lissabon · lokal udvikling

Skriv **Lissabon**, brug faste datoer, og angiv voksne og værelser under **Flere søgevalg**. Klik **Hent hotelpris fra INT Lisboa Suites**. Hotelprisen vises separat, med et ekstra overslag ved præcist flymatch. Det er en personlig afprøvning, ikke en tilladelse til offentlig genudgivelse. Hotel Mundial frabeder sig crawling af bookingtrinnene; integrationen læser i stedet INT Lisboa Suites' offentlige hotelresultat.[51][55]

`POST /api/hotel-example` er kun aktiv i udvikling. Ét HTML-opslag hos Octorate med hotel-id, ankomst, afrejse, sprog og voksne uden børn. Siden foreslår selv værelsesantal: Accepter kun ét dobbeltværelse til 1–2 voksne eller et udtrykkeligt samlet tilbud på to dobbeltværelser til 3–4 voksne. Ved ukendt format, anden prisplan eller uoverensstemmende antal vises ingen pris. Turistskat holdes separat. 15 minutters cache, højst 12 forskellige opslag pr. cachevindue pr. serverproces, pause ved netværksfejl. Ingen reservation eller kald til en rejse-API.

## Øvrige hoteller i Lissabon

Hotel Mundial: Agentens to browserforsøg fejlede. En separat tekstudtrækning med ankomst 10. februar 2027, syv nætter og værelser til 2+1 voksne viste faktisk otte resultater. Men siden bad stadig om valg af første værelse. 4.640 DKK var en værelsespris med medlemsfordel og uden skatter og gebyrer. 0 DKK var ikke et tilbud. Ingen pris blev godkendt for begge værelser.[47]

Hotel Roma: Den tilgængelige formular viste én gæstegruppe. Ingen verificeret pris for en fordeling på to værelser.[48]

## Afgrænsning

AirHint advarer om, at priser kan være ufuldstændige eller forældede. Robots-filen er ikke en licens. Der er ikke dokumenteret ret til offentlig genudgivelse. Derfor virker funktionen kun i udvikling, efter klik, med 15 minutters genbrug af samme måned og pause ved fejl. Brug kun kilden, hvor det er tilladt.[40][42]

Der vises højst tre rækker. Hvis begge datoer ikke matcher, mærkes de som andre datoer fra samme måned og år. Beløb omregnes ikke, multipliceres ikke og indgår ikke i rejsebudgettet. Tidspunktet er hentetid, ikke tidspunkt for sælgerkontrol. Et manglende match siger intet om tilgængelighed. Testene dækker én aften og samme netværk, ikke stabilitet over flere dage. Næste afgørende prøve er en sælgerpris for tre voksne og en hotelpris for alle syv nætter med to værelser.

## Sources

[3] https://www.reddit.com/r/webscraping/comments/1szuosd/flight_apis_vs_scraping_what_actually_works_in
[6] https://www.reddit.com/r/webscraping/comments/1s55f3t/google_hotels_scraping_the_wrong_prices
[9] https://github.com/AWeirdDev/flights
[13] https://www.flytap.com/da_dk/flyrejser-fra-kobenhavn-til-lissabon
[19] https://rejsespejder.dk/afbudsrejser/afbudsrejser-fra-kobenhavn
[25] https://www.aviasales.com/terms-of-use
[29] https://www.flytap.com/en-ca/legal-info/terms-and-conditions
[33] https://www.aviasales.com/search/CPH1002LIS17023
[34] https://www.norwegian.com/dk/ipc/availability/avaday?A_City=CPH&B_City=LIS&D_Day=10&D_Month=202702&R_Day=17&R_Month=202702&AdultCount=3&TripType=2
[37] https://www.google.com/robots.txt
[38] https://www.azair.eu
[40] https://deals.airhint.com/terms
[42] https://deals.airhint.com/robots.txt
[44] https://deals.airhint.com/cheapest-deals/return/CPH/LIS/2
[45] https://deals.airhint.com/cheapest-deals/return/CPH/LIS/3
[46] https://deals.airhint.com/cheapest-deals/return/CPH/PMI/2
[47] https://www.hotel-mundial.pt
[48] https://www.hotelroma.pt/en
[51] https://www.hotel-mundial.pt/robots.txt
[55] https://www.intlisbonsuites.pt
