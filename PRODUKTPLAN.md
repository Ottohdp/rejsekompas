# Rejsekompas: krav og udviklingsrækkefølge

## Førstegangsbrugeren

- **Kom hurtigt i gang:** Angiv afrejse, destination eller »alle destinationer«, datoer eller fleksibilitet, antal voksne/værelser og ét samlet budget. Brug forståelige lufthavns- og destinationsnavne. Booking.com samler datoer og gæster tidligt i søgningen; lastminute.com bruger en tilsvarende søgning for fly + hotel.[1][2]
- **Se den reelle pris:** Vis basisprisen for hele gruppen, plus kendte tillæg. Markér ukendte tillæg og vis dem aldrig som 0 kr. Undlad rabatprocenter uden dokumenteret sammenligningsgrundlag; EU-Kommissionens kontrolarbejde fremhæver skjulte tillæg og misvisende prisfordele.[4]
- **Se hvorfor noget anbefales:** Skeln mellem faste krav (budget, datoer m.m.) og ønsker (pool, strand, direkte fly). Vis bedømmelse, antal anmeldelser og en kort, konkret begrundelse. EU-Kommissionen refererer en undersøgelse, hvor 71 % tillagde anmeldelser betydning ved valg af feriebolig.[4]
- **Sammenlign og håndtér afvigelser:** Vis flytider/datoer, antal nætter, beliggenhed, relevante betingelser og separate udbyderlinks. Når der ikke er match, foreslå en ændring. Når søgningen fejler, vis at der kan prøves igen.
- **Ingen tvivl om datakvalitet:** Demopriser må ikke kunne bookes. Levende priser skal have kilde, valuta og tidspunkt og må først kaldes bekræftede, når de matcher tilbuddet hos udbyderen. To separate køb præsenteres ikke som én pakkerejse.
- **Brug på mobil og med tastatur:** Formularen skal kunne udfyldes med tydelige labels, og resultater, fejl og valg skal kunne aflæses uden vandret scroll.

## Udviklerens plan

| Rækkefølge | Arbejde | Godkendelseskriterium |
|---|---|---|
| 1 · Implementeret | Skeln demo og bookbare kilder pr. rejseforslag. | Et forslag med demo-fly eller -hotel mærkes og viser ingen bookinghandling. Ingen knap uden funktion. |
| 2 · Implementeret | Gør søgeflowets tilstande tydelige. | Startsiden viser ingen resultatfejl. Søgning, ingen match og teknisk fejl har særskilte beskeder. Gentagen afsendelse bremses under søgning. |
| 3 · Implementeret | Afvis manglende eller ugyldige basispriser, før en kilde vælges. | Flyplaner uden pris eller ugyldige hotelpriser vises ikke som billige tilbud. En tom kilde blokerer ikke næste kilde. |
| 4 · Implementeret | Brug en tilladt priskilde eller aftal, at første produkt er demo + tydeligt markerede udbydersøgninger. Trip.com-scraperen er fjernet: den kunne ikke dokumentere priser eller links for det valgte selskab, og tilladelsen er ikke verificeret. Kandidater og begrænsninger er dokumenteret i `LIVEPILOT.md`. | Én fuld søgning med returrejse for alle valgte rejsende, hotelpris for alle værelser og nætter, dokumenteret valuta og links til de konkrete tilbud. Ingen betalte API-kald. **Verificeret 2026-12-13:** StayAPI free tier (MCP) leverede DKK-priser for fly og hotel med gyldige links til livepilotens scenarie (Lisboa 10.–17. feb 2027, 3 voksne, 2 værelser). Se `TESTING.md` afsnit 7. |
| 5 · Delvist | Skærp destinationer, prisoversigt, ønskefiltre og tilgængelighed. Udfoldelige rejsedetaljer er bygget; liveprisopdatering og hotelbetingelser er ikke verificeret. | Bruger kan ændre budget/datoer uden at starte forfra, se tillæg og sammenligne match, bedømmelse og pris. |
| 6 · Valgt | B (Rejsegalleri) er valgt som fast layout. A og C er arkiveret i Git-historikken; appen har ikke længere en layoutvælger. | Samme søgning, rangerede resultater og mærkning af demoeksempler på desktop og mobil. |

Efter hver stor ændring: automatiseret regressionstest og en lokal browsersøgning, inklusive mindst én fejl- eller tom tilstand. Gem resultatet i `TESTING.md`.

### Begrænsning for Makcorps

Det relevante flow er destinationsopslag `/mapping` → destinationspriser `/city`; `/hotel` slår ét specifikt hotel op.[3] Projektets tidligere live-test registrerede `Limit reached` på `/city`. Der er ikke bestilt et abonnement eller verificeret nye livepriser i denne runde. At en adapter indlæses, eller at demoen returnerer forslag, beviser ikke, at priserne er live.

## Udførelse i Rejsegalleriet

1. **Søgning og validering.** Afvis umulige datoer, returdato samme dag eller før afrejse, ugyldig lufthavnskode og fleksibilitet uden for 0–7 dage. Vis en konkret besked uden at nulstille formularen.
2. **Korrekte kombinationer.** Bevar den oprindelige destinationsidentitet. En landesøgning kan bruge alle matchende destinationer som kandidater til top fem. Hotelopholdet starter, når udrejsen lander, og slutter, når hjemflyet afgår. Brede og fleksible søgninger kører på demodata, så en interaktion ikke udløser en serie ubekræftede API-kald. Ældre adaptere er deaktiveret som standard, også når gamle nøgler stadig er sat.
3. **Priser og krav.** Vis fly og hotel separat for hele gruppen, med tillæg uden for basisprisen. Tilbyd faste krav til afkrydsede ønsker, inkl. højst 800 m til stranden når afstanden er oplyst; som standard bruges ønskerne til rangering.
4. **Livepilot – kræver adgang og tilladelse.** Begynd med én destinationssøgning og ét fast datopar med en tilladt kilde uden betaling. Test en rigtig returrejse for tre voksne og et helt hotelophold på to værelser. Dokumentér valuta, prisomfang, belægning, kilde, tidspunkt og to links til samme tilbud. Sammenhold resultaterne med det, udbyderne viser, uden at booke. Stop, hvis et nødvendigt endpoint eller et bookinglink kræver betaling, ikke kan verificeres eller ikke kan bruges på de tilladte vilkår.
5. **Efter livepilot.** Tilføj prisopdatering med kildens udløbstid, og vis om prisen er ændret eller ikke kunne bekræftes. Vis kun faktiske vilkår, afgifter og flytider, når kilden har dem. Tilføj derefter cache, afgrænset søgning for flere datoer/destinationer og kvotestyring med test mod den aftalte gratiskvote. Layout B ændres ikke af datakildevalget.

Pilotforsøget gav livepriser og links fra begge API’er. Ktemia er næste kandidat, fordi både fly og hotel blev prissat i DKK på Free. Bevar demoen, indtil datoer, belægning og pris er bekræftet hos begge sælgere, og retten til at vise data er afklaret. Se [LIVEPILOT.md](LIVEPILOT.md).

## Sources

[1] https://www.booking.com — Booking.com
[2] https://www.lastminute.com/holidays — lastminute.com: Package holidays
[3] https://www.makcorps.com/documentation — Makcorps Documentation
[4] https://commission.europa.eu/topics/consumers/consumer-rights-and-complaints/enforcement-consumer-protection/sweeps_en — European Commission: Sweeps
