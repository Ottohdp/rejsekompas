# Livepilot: gratis fly- og hotelpriser

**Status: livepriser og links modtaget fra begge API’er.** Den fulde rejsepris blev ikke bekræftet hos sælgerne, så ingen ny udbyder er aktiveret i appen. Der blev ikke købt en plan eller foretaget en booking.

Pilot 7. december 2026: København–Lissabon tur/retur 10.–17. februar 2027, tre voksne og to hotelværelser.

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
