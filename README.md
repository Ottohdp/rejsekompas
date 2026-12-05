# Rejsekompas

Dansk prototype til at finde og sammenligne fly + hotel ud fra datoer, budget og rejseønsker. Demoresultater er illustrative og kan ikke bookes.

## Lokal demo

Brug Node.js 26 til lokal udvikling og test (verificeret med 26.13.1).

```sh
npm ci
npm run dev -- --port 3001
```

Åbn [localhost:3001](http://localhost:3001), og søg fx efter Gran Canaria med standarddatoerne. Vælg **Sammenligning**, **Rejsegalleri** eller **Budgetoverblik** øverst; du kan skifte uden en ny søgning. Demoen kræver ingen API-nøgler. Hvis porten allerede bruges, vælg en anden med `--port`.

Kilder kan konfigureres server-side via en lokal `.env.local` (se `.env.example`). Aktivér kun kilder, hvor du har adgang og tilladelse. Makcorps' destinationspriser er ikke verificeret på gratisplanen; demotilbud er ikke en erstatning for livepriser. Den eksperimentelle Trip.com-scraper bruges ikke længere af appen. Gamle værdier for `ENABLE_SCRAPING` og `TRIP_COM_SCRAPER_URL` kan fjernes fra `.env.local`.

## Kontrol og videre udvikling

```sh
npm test
npm run test:integration
npm run lint
npx tsc --noEmit
npm run build
```

Se [produktplanen](PRODUKTPLAN.md) og [testrapporten](TESTING.md).
