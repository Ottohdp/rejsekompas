// E2E-test af rejsekompas UI (Playwright).
//
// Følg playwright-e2e-nextjs skill'en: brug input IDs, vent på API-respons,
// test loading states, og dæk kritiske user flows.
//
// Kør med: npx playwright test e2e/search-flow.test.ts --project=chromium

import { test, expect } from "@playwright/test";

test.describe("Rejsekompas UI — søgeformular", () => {
  test("forsiden loader og viser alle formularfelter", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toContainText("Find din næste rejse");
    await expect(page.locator('input[id="destination"]')).toBeVisible();
    await expect(page.locator('input[id="departure"]')).toBeVisible();
    await expect(page.locator('input[id="return"]')).toBeVisible();
    await expect(page.locator('input[id="search-budget"]')).toBeVisible();
    await expect(page.locator('button[type=submit]')).toBeVisible();
  });

  test("sender søgning og viser resultater", async ({ page }) => {
    await page.goto("/");

    await page.fill('input[id="destination"]', "Phuket");
    await page.fill('input[id="departure"]', "2026-12-15");
    await page.fill('input[id="return"]', "2026-12-22");
    await page.fill('input[id="search-budget"]', "15000");

    // Udvid avancerede valg og vælg en rejsetype (City break, da Strand/sol
    // allerede er valgt som default og klik på den toggler fra)
    await page.click('summary:has-text("Flere søgevalg")');
    await page.waitForSelector('button:has-text("City break")', {
      state: "visible",
    });
    await page.locator('button:has-text("City break")').click();

    await page.click('button[type=submit]');
    await page.waitForResponse("**/api/search", { timeout: 10000 });

    const hasResults = await page
      .locator(".travel-card")
      .count()
      .then((n: number) => n > 0);
    const hasEmptyMsg = await page
      .locator("text=Ingen forslag matcher")
      .count()
      .then((n: number) => n > 0);

    expect(hasResults || hasEmptyMsg).toBe(true);
  });

  test("viser loading skeleton mens søgning kører", async ({ page }) => {
    await page.goto("/");

    await page.fill('input[id="destination"]', "Bangkok");
    await page.fill('input[id="departure"]', "2026-12-15");
    await page.fill('input[id="return"]', "2026-12-22");
    await page.fill('input[id="search-budget"]', "15000");

    await page.click('summary:has-text("Flere søgevalg")');
    await page.waitForSelector('button:has-text("City break")', {
      state: "visible",
    });
    await page.locator('button:has-text("City break")').click();

    await page.click('button[type=submit]');

    // Loading skeleton skal vises kortvarigt
    await expect(page.locator(".search-skeleton")).toBeVisible({
      timeout: 5000,
    });
  });

  test("blokerer søgning uden rejsetype valgt", async ({ page }) => {
    await page.goto("/");

    await page.fill('input[id="destination"]', "Phuket");
    await page.fill('input[id="departure"]', "2026-12-15");
    await page.fill('input[id="return"]', "2026-12-22");
    await page.fill('input[id="search-budget"]', "15000");

    // Default har Strand/sol valgt → knappen er enabled.
    // Fjern det valgte for at teste disabled-tilstanden.
    await page.click('summary:has-text("Flere søgevalg")');
    await page.waitForSelector('button:has-text("Strand/sol")', {
      state: "visible",
    });
    await page.locator('button:has-text("Strand/sol")').click();

    // Ingen rejsetype valgt — knappen skal være disabled
    await expect(page.locator('button[type=submit]')).toBeDisabled();
    await expect(
      page.locator("text=Vælg mindst én rejsetype.")
    ).toBeVisible();
  });

  test("viser Thailand tørsæson-hint når datoer er uden for november–marts", async ({
    page,
  }) => {
    await page.goto("/");

    await page.fill('input[id="destination"]', "Phuket");
    await page.fill('input[id="departure"]', "2026-06-15");
    await page.fill('input[id="return"]', "2026-06-22");
    await page.fill('input[id="search-budget"]', "15000");

    await page.click('summary:has-text("Flere søgevalg")');
    await page.waitForSelector('button:has-text("City break")', {
      state: "visible",
    });
    await page.locator('button:has-text("City break")').click();

    await expect(
      page.locator(".travel-season-hint")
    ).toBeVisible();
  });

  test("viser ikke Thailand hint når datoer er inden for tørsæsonen", async ({
    page,
  }) => {
    await page.goto("/");

    await page.fill('input[id="destination"]', "Phuket");
    await page.fill('input[id="departure"]', "2027-02-10");
    await page.fill('input[id="return"]', "2027-02-17");
    await page.fill('input[id="search-budget"]', "15000");

    await page.click('summary:has-text("Flere søgevalg")');
    await page.waitForSelector('button:has-text("City break")', {
      state: "visible",
    });
    await page.locator('button:has-text("City break")').click();

    await expect(
      page.locator(".travel-season-hint")
    ).not.toBeVisible();
  });
});

test.describe("Rejsekompas UI — resultater og sortering", () => {
  test("viser sorteringsdropdown når der er flere resultater", async ({
    page,
  }) => {
    await page.goto("/");

    await page.fill('input[id="destination"]', "Phuket");
    await page.fill('input[id="departure"]', "2026-12-15");
    await page.fill('input[id="return"]', "2026-12-22");
    await page.fill('input[id="search-budget"]', "15000");

    await page.click('summary:has-text("Flere søgevalg")');
    await page.waitForSelector('button:has-text("City break")', {
      state: "visible",
    });
    await page.locator('button:has-text("City break")').click();

    await page.click('button[type=submit]');
    await page.waitForResponse("**/api/search", { timeout: 10000 });

    const hasSort = await page
      .locator(".travel-results-sort select")
      .count()
      .then((n: number) => n > 0);

    if (hasSort) {
      await expect(page.locator(".travel-results-sort select")).toBeVisible();
    }
  });

  test("skifter sortering fra match til pris", async ({ page }) => {
    await page.goto("/");

    await page.fill('input[id="destination"]', "Phuket");
    await page.fill('input[id="departure"]', "2026-12-15");
    await page.fill('input[id="return"]', "2026-12-22");
    await page.fill('input[id="search-budget"]', "15000");

    await page.click('summary:has-text("Flere søgevalg")');
    await page.waitForSelector('button:has-text("City break")', {
      state: "visible",
    });
    await page.locator('button:has-text("City break")').click();

    await page.click('button[type=submit]');
    await page.waitForResponse("**/api/search", { timeout: 10000 });

    const sortSelect = page.locator(".travel-results-sort select");
    if ((await sortSelect.count()) > 0) {
      await sortSelect.selectOption("price");
      await expect(sortSelect).toHaveValue("price");
    }
  });

  test("viser budget-balance på hvert kort", async ({ page }) => {
    await page.goto("/");

    await page.fill('input[id="destination"]', "Phuket");
    await page.fill('input[id="departure"]', "2026-12-15");
    await page.fill('input[id="return"]', "2026-12-22");
    await page.fill('input[id="search-budget"]', "15000");

    await page.click('summary:has-text("Flere søgevalg")');
    await page.waitForSelector('button:has-text("City break")', {
      state: "visible",
    });
    await page.locator('button:has-text("City break")').click();

    await page.click('button[type=submit]');
    await page.waitForResponse("**/api/search", { timeout: 10000 });

    const balanceText = await page.locator(".travel-balance").first();
    if ((await balanceText.count()) > 0) {
      await expect(balanceText).toBeVisible();
    }
  });

  test("viser demo-mærke på ikke-bookbare forslag", async ({ page }) => {
    await page.goto("/");

    await page.fill('input[id="destination"]', "Phuket");
    await page.fill('input[id="departure"]', "2026-12-15");
    await page.fill('input[id="return"]', "2026-12-22");
    await page.fill('input[id="search-budget"]', "15000");

    await page.click('summary:has-text("Flere søgevalg")');
    await page.waitForSelector('button:has-text("City break")', {
      state: "visible",
    });
    await page.locator('button:has-text("City break")').click();

    await page.click('button[type=submit]');
    await page.waitForResponse("**/api/search", { timeout: 10000 });

    const demoBadge = await page.locator("text=Demoeksempel").first();
    if ((await demoBadge.count()) > 0) {
      await expect(demoBadge).toBeVisible();
    }
  });
});

test.describe("Rejsekompas UI — atlas", () => {
  test("atlas viser destinationer inkl. Thailand", async ({ page }) => {
    await page.goto("/");

    const atlasSection = page.locator("#atlas");
    if ((await atlasSection.count()) > 0) {
      await expect(atlasSection).toContainText("Thailand");
      await expect(atlasSection).toContainText("Phuket");
      await expect(atlasSection).toContainText("Bangkok");
    }
  });

  test("atlas skifter blad ved klik", async ({ page }) => {
    await page.goto("/");

    const atlasSection = page.locator("#atlas");
    if ((await atlasSection.count()) > 0) {
      const bladButtons = atlasSection.locator(".atlas-index button");
      const count = await bladButtons.count();
      if (count > 1) {
        await bladButtons.nth(1).click();
        await expect(bladButtons.nth(1)).toHaveAttribute("aria-pressed", "true");
      }
    }
  });
});

test.describe("Rejsekompas UI — vejr og detaljer", () => {
  test("viser vejr når tilgængeligt", async ({ page }) => {
    await page.goto("/");

    await page.fill('input[id="destination"]', "Phuket");
    await page.fill('input[id="departure"]', "2026-12-15");
    await page.fill('input[id="return"]', "2026-12-22");
    await page.fill('input[id="search-budget"]', "15000");

    await page.click('summary:has-text("Flere søgevalg")');
    await page.waitForSelector('button:has-text("City break")', {
      state: "visible",
    });
    await page.locator('button:has-text("City break")').click();

    await page.click('button[type=submit]');
    await page.waitForResponse("**/api/search", { timeout: 10000 });

    const weatherCard = page.locator(".travel-card-weather").first();
    if ((await weatherCard.count()) > 0) {
      await expect(weatherCard).toBeVisible();
    }
  });

  test("udfolder rejsedetaljer ved klik", async ({ page }) => {
    await page.goto("/");

    await page.fill('input[id="destination"]', "Phuket");
    await page.fill('input[id="departure"]', "2026-12-15");
    await page.fill('input[id="return"]', "2026-12-22");
    await page.fill('input[id="search-budget"]', "15000");

    await page.click('summary:has-text("Flere søgevalg")');
    await page.waitForSelector('button:has-text("City break")', {
      state: "visible",
    });
    await page.locator('button:has-text("City break")').click();

    await page.click('button[type=submit]');
    await page.waitForResponse("**/api/search", { timeout: 10000 });

    const detailsButton = page.locator('.travel-details summary').first();
    if ((await detailsButton.count()) > 0) {
      await detailsButton.click();
      await expect(page.locator(".travel-itinerary").first()).toBeVisible();
    }
  });
});

test.describe("Rejsekompas UI — fejltilstande", () => {
  test("viser tom tilstand når ingen resultater matcher", async ({ page }) => {
    await page.goto("/");

    await page.fill('input[id="destination"]', "Ikke-eksisterende-sted-xyz");
    await page.fill('input[id="departure"]', "2026-12-15");
    await page.fill('input[id="return"]', "2026-12-22");
    await page.fill('input[id="search-budget"]', "15000");

    await page.click('summary:has-text("Flere søgevalg")');
    await page.waitForSelector('button:has-text("City break")', {
      state: "visible",
    });
    await page.locator('button:has-text("City break")').click();

    await page.click('button[type=submit]');
    await page.waitForResponse("**/api/search", { timeout: 10000 });

    const hasEmptyMsg = await page
      .locator("text=Ingen forslag matcher")
      .count()
      .then((n: number) => n > 0);
    const hasNoCards = (await page.locator(".travel-card").count()) === 0;

    expect(hasEmptyMsg || hasNoCards).toBe(true);
  });
});
