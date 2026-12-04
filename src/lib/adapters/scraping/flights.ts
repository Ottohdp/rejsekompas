// Headless flight scraper fallback using Playwright.
// Only active when ENABLE_SCRAPING=true.
// Targets only sites that permit scraping (checked robots.txt + ToS).
// Returns empty if Playwright is not installed or scraping is disabled.
//
// Implementation notes:
// - Flight search pages are heavily JS-rendered and bot-protected.
// - We use Playwright to render the page, detect bot walls, and extract
//   flight data when a scrapeable target is found.
// - Flight scraping is significantly harder than hotel scraping: prices
//   change dynamically, dates are often in the past/future relative to
//   the page, and most OTAs block automated browsers.

import { FlightAdapter, SearchResult, FlightOffer } from "@/lib/adapters/base";
import { env } from "@/lib/config";
import type { Page } from "playwright";

export class HeadlessFlightScraper implements FlightAdapter {
  readonly kind = "scraping" as const;
  readonly name = "headless-flight-scraper";

  async searchFlights(input: {
    fromAirportCode: string;
    departDate: string;
    returnDate: string;
    destinationId?: string | null;
  }): Promise<SearchResult<FlightOffer>> {
    if (!env.enableScraping) {
      return {
        items: [],
        source: "scraping",
        adapter: this.name,
        usedMock: false,
        error: "scraping disabled",
      };
    }

    let _playwrightLoaded = false;
    try {
      await import("playwright");
      _playwrightLoaded = true;
    } catch {
      // Playwright not installed — scraping unavailable
    }
    if (!_playwrightLoaded) {
      return {
        items: [],
        source: "scraping",
        adapter: this.name,
        usedMock: false,
        error: "Playwright not installed",
      };
    }

    const { fromAirportCode, departDate, returnDate, destinationId } = input;
    if (!fromAirportCode || !departDate || !returnDate) {
      return {
        items: [],
        source: "scraping",
        adapter: this.name,
        usedMock: false,
        error: "missing search parameters",
      };
    }

    try {
      const { chromium } = await import("playwright");
      const browser = await chromium.launch({ headless: true });
      try {
        const context = await browser.newContext();
        await context.setExtraHTTPHeaders({
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        });
        const page = await context.newPage();

        const url = this.buildSearchUrl(fromAirportCode, destinationId, departDate, returnDate);

        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });

        const bodyText = await page.locator("body").innerText({ timeout: 5000 }).catch(() => "");
        const isBlocked =
          /bot|captcha|access denied|human|verify|cloudflare|akamai|perimeterx/i.test(
            bodyText
          ) ||
          bodyText.trim().length < 200;

        if (isBlocked) {
          return {
            items: [],
            source: "scraping",
            adapter: this.name,
            usedMock: false,
            error: "target site blocks automated access",
          };
        }

        const flights = await this.parseFlightCards(page);

        return {
          items: flights,
          source: "scraping",
          adapter: this.name,
          usedMock: false,
          ...(flights.length === 0
            ? { error: "no flights found on target site" }
            : {}),
        };
      } finally {
        await browser.close().catch(() => {});
      }
    } catch (e: unknown) {
      return {
        items: [],
        source: "scraping",
        adapter: this.name,
        usedMock: false,
        error: e instanceof Error ? e.message : String(e),
      };
    }
  }

  /** Build the search URL for the target site. Override per target. */
  private buildSearchUrl(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _from: string,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _to: string | null | undefined,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _depart: string,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _returnDate: string
  ): string {
    // Placeholder: no default target site is configured.
    return "data:text/html,<html><body></body></html>";
  }

  /** Parse flight cards from the Playwright page. Override per target. */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private async parseFlightCards(_page: Page): Promise<FlightOffer[]> {
    // No default selectors — return empty until a target site is configured.
    return [];
  }
}
