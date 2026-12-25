import { test, expect } from "@playwright/test";
import { defaultFormValues } from "../src/components/search/defaults";
import { listDestinations, offersForDates } from "../src/lib/mockOffers";
import { scoreAndRankTrip } from "../src/lib/scoring";

const form = defaultFormValues;
const { flights, hotels } = offersForDates(form.departureDate, form.returnDate, form.fromAirportCode);
const [seed] = scoreAndRankTrip(form, listDestinations(), flights, hotels).proposals;
const fixture = [
  { ...seed, id: "qa-one", isDemo: true, score: 1, totalBasisDKK: 9000, flightBasisDKKTotal:3000, hotelBasisDKKTotal:6000, flight: {...seed.flight, id:"qa-f1",direct:true}, hotel: {...seed.hotel, id:"qa-h1",name:"QA Hotel One",rating:9.5,reviewCount:30,beachDistanceKm:0.6}},
  { ...seed, id: "qa-two", isDemo: true, score: 0.9, totalBasisDKK: 6000, flightBasisDKKTotal:2500, hotelBasisDKKTotal:3500, flight: {...seed.flight,id:"qa-f2",direct:false}, hotel: {...seed.hotel,id:"qa-h2",name:"QA Hotel Two",rating:8.5,reviewCount:20,beachDistanceKm:1.2}}
];
for (const width of [320,390,768,1440]) {
  test(`all views and actual user flow at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({width,height:900});
    let searchCalls = 0;
    let blocked = 0;
    const errors: string[] = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin !== "http://127.0.0.1:31987") { blocked++; await route.abort(); return; }
      if (url.pathname === "/api/search") {
        searchCalls++;
        await route.fulfill({ json: {status:"ok",proposals:fixture} });
      } else if (url.pathname === "/api/search-history") {
        await route.fulfill({json:{entries:[],trend:{firstPrice:null,lastPrice:null,change:null,entries:[]}}});
      } else if (url.pathname.startsWith("/api/")) { blocked++; await route.abort(); }
      else await route.continue();
    });
    const checkWidth = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
    const snapshot = async (label: string) => { if (width === 390 || width === 1440) await page.screenshot({path:testInfo.outputPath(label + ".png"), fullPage:true}); };
    await page.goto("/");
    await expect(page.getByRole("heading",{level:1})).toContainText("Find din næste rejse");
    await checkWidth();
    await snapshot("01-search");
    await page.getByRole("button",{name:"Opdag",exact:true}).click();
    await expect(page.getByRole("region",{name:"Rejseatlas"})).toBeVisible();
    await expect(page.getByRole("heading",{level:1})).toContainText("Opdag");
    await page.getByRole("button",{name:"Blad 7: Krabi"}).click();
    await expect(page.locator(".atlas-image img")).toHaveJSProperty("complete",true);
    expect(await page.locator(".atlas-image img").evaluate((image: HTMLImageElement)=>image.naturalWidth)).toBeGreaterThan(0);
    await checkWidth();
    await snapshot("02-discover");
    await page.getByRole("button",{name:/Vælg Krabi/}).click();
    await expect(page.locator("#destination")).toHaveValue("Krabi");
    expect(searchCalls).toBe(0);
    await page.getByRole("button",{name:"Søg rejser",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Rejseforslag"})).toBeVisible();
    await expect(page.getByText("2 af 2 forslag vises")).toBeVisible();
    await page.getByRole("combobox",{name:"Sortér forslag"}).selectOption("price");
    await expect(page.locator(".travel-result-card").first()).toContainText("QA Hotel Two");
    await page.getByLabel("Hotel 9+/10 med anmeldelser").check();
    await expect(page.getByText("1 af 2 forslag vises")).toBeVisible();
    await page.getByRole("button",{name:"Nulstil filtre"}).click();
    await page.getByLabel("Sammenlign QA Hotel One").check();
    await page.getByLabel("Sammenlign QA Hotel Two").check();
    await expect(page.locator(".comparison-table")).toBeVisible();
    await page.getByRole("button",{name:"Gem forslag",exact:true}).first().click();
    await page.getByRole("button",{name:"Gemte (1)",exact:true}).click();
    await expect(page.getByText(/Tidligere basispris for gruppen/)).toBeVisible();
    await expect(page.getByText(/^2 voksne · 1 værelse$/)).toBeVisible();
    await checkWidth();
    await snapshot("04-saved");
    await page.getByRole("button",{name:"Forslag",exact:true}).click();
    await expect(page.locator(".comparison-table")).toBeVisible();
    await checkWidth();
    await snapshot("03-results");
    await page.reload();
    await page.getByRole("button",{name:"Gemte (1)",exact:true}).click();
    await expect(page.getByText(/Tidligere basispris for gruppen/)).toBeVisible();
    await page.getByRole("button",{name:/Fjern QA Hotel/}).click();
    await expect(page.getByText(/Ingen gemte rejser endnu/)).toBeVisible();
    expect(searchCalls).toBe(1);
    expect(blocked).toBe(0);
    expect(errors).toEqual([]);
  });
}
