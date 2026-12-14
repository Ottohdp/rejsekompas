// E2E-test af rejsekompas søge-flow (Playwright).
//
// Kør med: npx playwright test e2e/search-flow.test.ts

import { test, expect } from "@playwright/test";

test.describe("Rejsekompas søge-flow", () => {
  test("forsiden loader og viser søgeformular", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toContainText("Find din næste rejse");
    await expect(page.locator('button[type=submit]')).toBeVisible();
  });

  test("søgeformular accepterer input og viser resultater", async ({ page }) => {
    await page.goto("/");

    // Udfyld destination
    await page.fill('input[id="destination"]', "Phuket");

    // Vælg datoer (december 2026, inden for vejr-API'ets rækkevidde)
    await page.fill('input[id="departure"]', "2026-12-15");
    await page.fill('input[id="return"]', "2026-12-22");

    // Indtast budget
    await page.fill('input[id="search-budget"]', "15000");

    // Send søgningen
    await page.click('button[type=submit]');

    // Vent på API-svar
    await page.waitForResponse("**/api/search", { timeout: 10000 });

    // Enten vises resultater eller tom tilstand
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

  test("søgning viser loading skeleton under indlæsning", async ({ page }) => {
    await page.goto("/");

    await page.fill('input[id="destination"]', "Bangkok");
    await page.fill('input[id="departure"]', "2026-12-15");
    await page.fill('input[id="return"]', "2026-12-22");
    await page.fill('input[id="search-budget"]', "15000");

    await page.click('button[type=submit]');

    // Loading skeleton skal vises kortvarigt
    await expect(page.locator(".search-skeleton")).toBeVisible({
      timeout: 5000,
    });
  });

  test("atlas viser destinationer inkl. Thailand", async ({ page }) => {
    await page.goto("/");

    // Åbn atlas hvis det findes på forsiden
    const atlasSection = page.locator("#atlas");
    if ((await atlasSection.count()) > 0) {
      await expect(atlasSection).toContainText("Thailand");
    }
  });
});
