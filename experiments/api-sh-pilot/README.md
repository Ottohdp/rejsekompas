# Isoleret API.SH-prispilot (stadig deaktiveret)

Kør fixtures uden konto, nøgle, netværk eller ekstra pakker:

    node --test pilot.test.mjs

Modulet har **ingen CLI, automatisk start, app-route eller implicit netværkstransport**. Det læser ikke miljøets hemmeligheder. Datoeksemplet er 13.–20. marts (AGP), 20.–27. marts (PMI) og 10.–17. april (ATH) 2027, to voksne, ét værelse; CPH–AGP/Malaga, CPH–PMI/Palma og CPH–ATH/Athens. Disse er testcases, ikke rejsetilbud.

## Dokumenterede API-ruter, kontrolleret 22. december 2026

- https://api.sh/docs/skyscanner-autocomplete : GET /skyscanner/v1/autocomplete for hotelby-ID; entydigt by- og landematch. Ved ukendt respons stopper den pågældende case.
- https://api.sh/docs/skyscanner-flights : GET /skyscanner/v1/flights; eksakte datoer, voksne og DKK, pris og booking-site pr. tilbud.
- https://api.sh/docs/skyscanner-hotels : GET /skyscanner/v1/hotels; eksakte datoer, voksne, værelser og DKK; price_type=total. Dokumentationen viser et per_night svar-eksempel, ikke en faktisk total-quote. Derfor accepterer pilotens strenge fixture kun det eksplicitte total-format, aldrig en beregnet hel-opholdspris fra ukendt/natlig basis.
- https://api.sh/docs : x-api-key-header, fresh=1, raw=0; cached og fetched_at skal foreligge ved observation. Den faktiske account-API's bucket-struktur er ikke dokumenteret præcist nok her til automatisk at validere gratisforbruget.
- https://api.sh/pricing : 1.000 gratis kreditter pr. måned ifølge leverandøren, uden krav om betalingskort. De tre valgte ruter annonceres til én kredit pr. kald.
- https://api.sh/docs/api-keys og https://api.sh/docs/billing : nøgle kan begrænses til bestemte endpoints og månedsforbrug, betaling/auto-topup og kreditsaldo skal tjekkes direkte.
- https://api.sh/legal/terms : tilladelser til faktuelle data er ikke blanket tilladelse til tredjepartsbeskyttet indhold, databaseudtræk eller offentlig genudgivelse. Ingen billeder, anmeldelsestekster eller rå svar gemmes.

## Aktiveringsport: skal være verificeret før et liveforsøg

1. Otto skal selv initiere/tilslutte den gratis konto og give særskilt afgrænset pilotadgang. Ingen betalingskort, ingen paid plan, ingen top-up-balance, ingen auto-topup. Der skal være mindst 18 faktisk uforbrugte gratis kreditter, og ingen andre samtidige forbrugere.
2. En dedikeret nøgle (kun de tre eksakte endpoints, månedsloft højst 18, kort udløb) sættes server-side via godkendt secret store; aldrig i Git, chat eller frontend. Vent til providerens begrænsninger er aktive. Bekræft én kredit pr. endpoint og kontoens virkelige gratis saldo.
3. En godkendt operatør kan derefter forsyne runPilot med eksplicit key, verificeret billing-readback (approval-objekt), og en HTTPS-fetch-transport. Approval er et manuelt dokumenteret input, ikke uafhængig autentificering af den rigtige konto. Den udløber lokalt efter fem minutter. Modulet må ikke kobles op, før ovenstående er bekræftet.
4. Normalt 15 forsøg (3 byopslag + 12 fly/hotel-opslag), maksimal lokal grænse 18. Ingen pagination, baggrundskørsler eller retries. Ved ukendt credit metadata, 4xx/5xx, timeout eller transportfejl stoppes piloten. Usikker debit må afstemmes i providerens dashboard; kør ikke igen blindt.
5. Resultatet er aldrig et bekræftet bookbart tilbud. Flugtens indre lufthavnsobjekter er afkortet i de offentlige svar-eksempler, så pilotresultatet beviser kun top-level søgeomfang + benenes datoer og konsistent pris/link, ikke faktisk lufthavn for hvert ben. Alle observationer har manuel sælgerkontrol som næste port. Hotellets prisbasis, gruppetotal, skatter/afgifter, flyselskab, bagage, begge retninger og aktualitet skal kontrolleres hos samme sælger. Ved overnatningsfly, manglende metadata eller uafklarede priser afvises kandidaten i dette afgrænsede pilotforsøg. Ingen salg/booking udføres.
6. Før integration i Rejsekompas: bekræft reelle responsfelter og vilkår, faktiske brug af gratis kreditter og alle tre sælgercases. Afvigelser betyder stop/inconclusive, ikke et opdigtet totalbeløb.

## Status

Fixturebaseret klient, ingen faktisk leverandørkørsel. Ingen konto, nøgle, betaling eller udrulning er oprettet. Ingen aktuel pris er hentet; de valgte datoer og alle fixturepriser er syntetiske.

De tre standarddatoer følger Opgavebogen #4. Et valgfrit dates-input er kun til fixturetests. Ingen produktionsforbindelse.
