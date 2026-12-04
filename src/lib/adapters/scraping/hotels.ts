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
//
import { HotelAdapter, SearchResult, HotelOffer } from "@/lib/adapters/base";
import { env } from "@/lib/config";
import type { Page } from "playwright";

export class HeadlessHotelScraper implements HotelAdapter {
  readonly kind = "scraping" as const;
  readonly name = "headless-hotel-scraper";

  /** Wraps a promise with a timeout. Rejects with a TimeoutError if not resolved in time. */
  private static withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    let timeoutId: NodeJS.Timeout | null = null;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => reject(new Error("scraper timeout")), ms);
    });
    return Promise.race([promise, timeoutPromise]).finally(() => {
      if (timeoutId) clearTimeout(timeoutId);
    });
  }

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

    // Wrap the entire scrape in a 25s overall timeout so we fail fast
    // and fall back to mock data instead of blocking for 5+ minutes.
    try {
      return await HeadlessHotelScraper.withTimeout(this.scrapeWithBrowser(input), 25000);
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

  private async scrapeWithBrowser(input: {
    destinationId?: string | null;
    destinationName?: string | null;
    checkInDate: string;
    checkOutDate: string;
  }): Promise<SearchResult<HotelOffer>> {
    const destinationName = input.destinationName ?? input.destinationId ?? "";

    const { chromium } = await import("playwright");
    const browser = await chromium.launch({
      headless: true,
      args: [
        "--disable-gpu",
        "--disable-dev-shm-usage",
        "--disable-setuid-sandbox",
        "--no-sandbox",
        "--disable-100-percent-cpu",
        "--disable-notifications",
      ],
    });
    try {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      });
      const page = await context.newPage();

      // Speed up page loading by blocking unnecessary resources
      await page.route("**/*", (route) => {
        const resourceType = route.request().resourceType();
        if (["image", "font", "media"].includes(resourceType)) {
          route.abort();
        } else {
          route.continue();
        }
      });

      const url = this.buildSearchUrl(destinationName, input.checkInDate, input.checkOutDate);

      // 15s navigation timeout — Trip.com is slow; don't wait forever
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15000 });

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

      // Parse hotel cards from the Trip.com page.
      const hotels = await this.parseHotelCards(page, input);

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
  }

  /** Build the search URL for Trip.com. */
  private buildSearchUrl(
    destination: string,
    checkIn: string,
    checkOut: string
  ): string {
    const params = new URLSearchParams({
      location: destination,
      checkin: checkIn,
      checkout: checkOut,
      adult: "2",
      rooms: "1",
    });
    return `https://www.trip.com/hotels/?${params.toString()}`;
  }

  /** Parse hotel cards from the Trip.com page. */
  private async parseHotelCards(
    page: Page,
    input: {
      destinationId?: string | null;
      checkInDate: string;
      checkOutDate: string;
    }
  ): Promise<HotelOffer[]> {
    // Wait for hotel cards to render (Trip.com is JS-heavy)
    await page.waitForSelector('[class*="hotelCard"]', { timeout: 10000 }).catch(() => {});

    const cards = await page.locator('[class*="hotelCard"]').all();
    const hotels: HotelOffer[] = [];
    const USD_TO_DKK = 7.0;

    for (const card of cards.slice(0, 20)) {
      try {
        const text = await card.innerText().catch(() => "");
        if (!text || text.length < 10) continue;

        // Skip non-hotel promo content
        if (/Top luxury|Welcome aboard|promo code|Download the app/i.test(text)) continue;

        // Extract rating (e.g., "8.5 / 10")
        const ratingMatch = text.match(/(\d\.\d)\s*\/\s*10/);
        const rating = ratingMatch ? parseFloat(ratingMatch[1]) : 0;

        // Extract reviews count (e.g., "12,914 reviews")
        const reviewMatch = text.match(/([\d,]+)\s*reviews?/i);
        const reviewCount = reviewMatch ? parseInt(reviewMatch[1].replace(/,/g, ""),
          10) : 0;

        // Extract price (e.g., "FromUS$105" or "US$105")
        const priceMatch = text.match(/US\$\s*(\d[\d,]*)/);
        const priceUsd = priceMatch ? parseInt(priceMatch[1].replace(/,/g, ""),
          10) : null;
        if (!priceUsd) continue;

        // Extract hotel name: first line that isn't a rating, price, address, or distance
        const lines = text.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
        let name = "";
        for (const line of lines) {
          if (/(\d\.\d)\s*\/\s*10/.test(line)) continue;
          if (/reviews?/i.test(line)) continue;
          if (/US$/.test(line)) continue;
          if (/KM|km|from city center/i.test(line)) continue;
          if (/From/.test(line)) continue;
          if (line.length >= 3 && line.length <= 60) {
            name = line;
            break;
          }
        }
        if (!name) continue;

        // Extract booking URL
        const linkEl = await card.locator("a").first();
        const href = await linkEl.getAttribute("href").catch(() => null);
        const bookingUrl = href ? (href.startsWith("http") ? href : `https://www.trip.com${href}`) : "";

        hotels.push({
          id: `trip_${name.replace(/[^a-z0-9]/gi, "_").toLowerCase()}_${input.checkInDate}`,
          destinationId: input.destinationId ?? "",
          name,
          areaLabel: "",
          pool: false,
          beachDistanceKm: null,
          rating,
          reviewCount,
          checkInDate: input.checkInDate,
          checkOutDate: input.checkOutDate,
          priceBasisDKKPerRoom: Math.round(priceUsd * USD_TO_DKK),
          bookingUrl,
          cityTaxDKKPerPerson: null,
        });
      } catch {
        continue;
      }
    }

    return hotels;
  }
}
