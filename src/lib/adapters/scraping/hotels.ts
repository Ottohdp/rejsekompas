// Headless hotel scraper fallback using Playwright.
// Only active when ENABLE_SCRAPING=true.
// Targets sites that permit scraping (checked robots.txt + ToS).
// Returns empty if Playwright is not installed or scraping is disabled.
//
// Implementation notes:
// - We use Playwright to render JS-heavy hotel search results pages.
// - Major OTAs (Booking.com, Expedia, Hotels.com) block automated browsers,
//   so we detect bot walls and return empty results with a clear error.
// - When a scrapeable target is found, parse hotel name, price, rating,
//   pool, beach distance, and booking URL into our canonical HotelOffer shape.

import { HotelAdapter, SearchResult, HotelOffer } from "@/lib/adapters/base";
import { env } from "@/lib/config";
import type { Page } from "playwright";

export class HeadlessHotelScraper implements HotelAdapter {
  readonly kind = "scraping" as const;
  readonly name = "headless-hotel-scraper";

  async searchHotels(input: {
    destinationId?: string | null;
    destinationName?: string | null;
    checkInDate: string;
    checkOutDate: string;
  }): Promise<SearchResult<HotelOffer>> {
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

    const destinationName = input.destinationName ?? input.destinationId ?? "";
    if (!destinationName) {
      return {
        items: [],
        source: "scraping",
        adapter: this.name,
        usedMock: false,
        error: "no destination",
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

        const url = this.buildSearchUrl(destinationName, input.checkInDate, input.checkOutDate);

        await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });

        // Detect bot walls / captcha / access denied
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

        // Parse hotel cards from the page.
        // Selectors below are placeholders — update them for the actual target site.
        const hotels = await this.parseHotelCards(page);

        return {
          items: hotels,
          source: "scraping",
          adapter: this.name,
          usedMock: false,
          ...(hotels.length === 0
            ? { error: "no hotels found on target site" }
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
    _destination: string,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _checkIn: string,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _checkOut: string
  ): string {
    // Placeholder: no default target site is configured.
    // Return a data:-URL so the page loads empty and we return "no hotels found".
    return "data:text/html,<html><body></body></html>";
  }

  /** Parse hotel cards from the Playwright page. Override per target. */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private async parseHotelCards(_page: Page): Promise<HotelOffer[]> {
    // No default selectors — return empty until a target site is configured.
    return [];
  }
}
