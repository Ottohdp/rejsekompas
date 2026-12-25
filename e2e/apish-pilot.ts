import { expect, test } from "@playwright/test";

test("the loopback pilot keeps flights, hotels and on-demand review pages separate", async ({ page, request, baseURL }) => {
  const kinds: string[] = [];
  page.on("request", (req) => {
    if (new URL(req.url()).pathname === "/api/apish") kinds.push(req.postDataJSON().kind);
  });
  await page.goto("/");
  await page.getByLabel("Destination (by/land)").fill("Barcelona");
  await page.locator("#departure").fill("2027-05-10");
  await page.locator("#return").fill("2027-05-14");
  const flight = page.getByRole("button", { name: "Søg flypriser" });
  if (!await flight.isVisible()) await page.locator("summary").filter({ hasText: /Google/ }).click();
  expect(kinds).toEqual([]);
  await flight.click();
  await expect(page.getByText(/Fixture Air/)).toBeVisible();
  expect(kinds).toEqual(["flights"]);
  await page.getByRole("button", { name: "Søg hotelpriser" }).click();
  await expect(page.getByText("Barcelona Fixture Hotel").first()).toBeVisible();
  expect(kinds).toEqual(["flights", "hotels"]);
  await page.getByRole("button", { name: /Se anmeldelser/ }).click();
  await page.getByRole("button", { name: /Flere anmeldelser/ }).click();
  await expect(page.getByRole("button", { name: /Flere anmeldelser/ })).toHaveCount(0);
  expect(kinds).toEqual(["flights", "hotels", "reviews", "reviews"]);
  await expect(page.getByText(/Private Fixture Name|Not for republication/)).toHaveCount(0);

  const blocked = await request.post("/api/apish", {
    headers: { origin: "https://example.invalid" },
    data: { kind: "reviews", propertyToken: "ChoFixtureHotelBarcelona" },
  });
  expect(blocked.status()).toBe(404);
  const invalid = await request.post("/api/apish", {
    headers: { origin: baseURL! },
    data: { kind: "reviews", propertyToken: "https://example.invalid" },
  });
  expect(invalid.status()).toBe(400);

  await page.locator("#return").fill("2027-05-15");
  await expect(page.getByText(/Fixture Air|Barcelona Fixture Hotel/)).toHaveCount(0);
  expect(kinds).toHaveLength(4);
});
