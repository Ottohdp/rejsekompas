# Livepilot: gratis fly- og hotelpriser

**Status: StayAPI free tier verificeret med DKK-priser og gyldige links (2026-12-13).** Pilotens kvalitetskrav er opfyldt for hotel- og flydelen via StayAPI's MCP-endpoints. Bookinglinks peger på Booking.com/Google Flights, og priserne er observationer — ikke foretaget booking.

Pilot 7. december 2026: København–Lissabon tur/retur 10.–17. februar 2027, tre voksne og to hotelværelser.

## StayAPI (free tier) — VERIFICERET 2026-12-13

| Målt | Resultat |
|---|---|
| Fly CPH→LIS 10. feb 2027 | DKK 899 pr. voksen (lavest DKK 649 den 16. feb) |
| Fly LIS→CPH 17. feb 2027 | DKK 640 pr. voksen |
| Fly samlet (3×) | DKK 4.617 |
| Hotel The Cloud One Lisbon, 2 værelser, 7 nætter | DKK 10.683,57 (excl. skatter i alt DKK 1.478,21) |
| **Samlet rejsepris** | **DKK 15.300,57** |
| Valuta | DKK hele vejen |
| Links | Google Flights-søgning + Booking.com-hotelside |
| Betalte kald | 0 (free tier) |

Metode: `mcp__stayapi__google_travel_flights_calendar` og `mcp__stayapi__booking_search_hotels` / `booking_hotel_prices`. Detaljeret dokumentation i `TESTING.md` afsnit 7.

**Bemærkning:** Flypriser fra `google_travel_flights_calendar` er daglige prisobservationer (laveste pris pr. dato), ikke en bindende bookingpris. Hotelpriser er konkrete rate-forslag med refundabilitet og afbestillingsvilkår fra Booking.com.

## Kandidattabel (historisk, 2026-12-07)

| Kandidat | Målt i piloten | Resterende kontrol |
|---|---|---|
| Ktemia | Kontoopslag viste Free.[6] Fly- og hoteldetaljer returnerede DKK-priser og tilbudslinks, selv om prissiden anfører bookinglinks under Pro.[1][7][8] De valgte links gav HTTPS-omdirigeringer til sælgerne. 7 af 100 gratiskald brugt. | Sembo viste ruten og den citerede pris, men gruppestørrelsen blev ikke bekræftet. Lastminute viste en browserkontrol, Hotels.com kunne ikke indlæses, og Stayforlong viste en fejlside. Ingen hotelpris blev derfor bekræftet hos sælgeren. |
| SearchApi (Skyscanner-data) | Kontoopslag viste 100 gratis kreditter og intet abonnement.[9] API’et returnerede 861 flykombinationer og 35 hoteller, med fly i DKK og hotel i USD.[2][3][4] De udvalgte links førte til en Skyscanner-mellemside. 3 gratis kreditter brugt, inklusive et kald der udløb hos klienten. | Ingen afsluttende priskontrol hos sælgeren. Brugsret til tredjepartsdata skal afklares, og hotelbeløbene må ikke vises som DKK uden en dokumenteret kurs.[5] |

Ktemia er den bedste kandidat til næste afgrænsede pilot, fordi begge priser blev leveret i DKK. Eksempel fra API’et: 3.174 kr. for returrejsen og 12.834 kr. for Hotel Mundial for hele opholdet, dvs. 16.008 kr. for fly og hotel før eventuelle yderligere tillæg. Det er et øjebliksbillede, ikke et aktuelt tilbud eller en bekræftet slutpris.

**Før aktivering:** Bekræft de viste datoer, antal rejsende, værelser og prisomfang hos begge sælgere, og afklar tilladelsen til visning af priser og links. Beløb og link skal komme fra samme sælger og rate. Gem ikke API-nøgler eller tidsbegrænsede tilbudslinks i Git.

## Sources

[1] https://www.ktemia.com/pricing — Ktemia: Pricing
[2] https://www.searchapi.io/skyscanner-api — SearchApi: Skyscanner API
[3] https://www.searchapi.io/docs/skyscanner-flights-api — SearchApi: Skyscanner Flights API
[4] https://www.searchapi.io/docs/skyscanner-hotels-api — SearchApi: Skyscanner Hotels API
[5] https://www.searchapi.io/legal/terms — SearchApi: Terms of Service
[6] https://www.ktemia.com/docs/api/key — Ktemia: Key status
[7] https://www.ktemia.com/docs/api/flights/details — Ktemia: Flight details
[8] https://www.ktemia.com/docs/api/hotels/details — Ktemia: Hotel details
[9] https://www.searchapi.io/docs/account-api — SearchApi: Account API
