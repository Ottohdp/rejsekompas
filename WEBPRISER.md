# Webpriser uden rejse-API · 13. december 2026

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

Skriv **Lissabon**, brug faste datoer, og angiv voksne og værelser under **Flere søgevalg**. Klik **Hent hotelpris fra INT Lisboa Suites**. Søgeresultatet er separat fra fly, budget, filtre og demoforslag. Det er en personlig afprøvning, ikke en tilladelse til offentlig genudgivelse. Hotel Mundial frabeder sig crawling af bookingtrinnene; integrationen læser i stedet INT Lisboa Suites' offentlige hotelresultat.[51][55]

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
