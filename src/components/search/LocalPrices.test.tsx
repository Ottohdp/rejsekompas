import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SUNSET_CITIES } from "@/lib/sunsetHotels";
import { sunsetSource } from "./SunsetPrices";
import SearchForm from "./SearchForm";

const fetchedAt = "2027-01-01T10:00:00Z";
const sunset = { source: SUNSET_CITIES[0].baseUrl, fetchedAt, offers: [
  { hotel: "Alfa", totalDkk: 3000, nights: 7 },
  { hotel: "Beta", totalDkk: 2000, nights: null },
  { hotel: "Forkert", totalDkk: 500, nights: 4 },
] };
function setup(destinationQuery = "") {
  vi.stubEnv("NODE_ENV", "development");
  const fetchPage = vi.fn();
  vi.stubGlobal("fetch", fetchPage);
  render(<SearchForm initial={{ destinationQuery }} onSubmit={vi.fn()} />);
  return fetchPage;
}
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("selects all thirteen Sunset cities, fetches on click and resets when occupancy changes", async () => {
  const fetchPage = setup().mockResolvedValue(Response.json(sunset));
  for (const c of SUNSET_CITIES) expect(sunsetSource(c.key)).toBe(c.baseUrl);
  const city = screen.getByLabelText("Hotelby");
  expect(within(city).getAllByRole("option").slice(1).map(o => [o.getAttribute("value"), o.textContent]).sort())
    .toEqual(SUNSET_CITIES.map(c => [c.key, c.nameDa]).sort());
  fireEvent.change(city, { target: { value: "lisbon" } });
  expect(fetchPage).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Hent priser fra Sunset"));
  expect(await screen.findByText("Alfa")).toBeTruthy();
  expect(screen.queryByText("Forkert")).toBeNull();
  expect(fetchPage.mock.calls[0][0]).toBe("/api/sunset-prices");
  expect(JSON.parse(fetchPage.mock.calls[0][1].body)).toMatchObject({ cityKey: "lisbon", destinationQuery: "Lissabon", rooms: 1, travelersAdults: 2 });
  fireEvent.change(screen.getByLabelText("Antal værelser"), { target: { value: "2" } });
  expect(screen.queryByText("Alfa")).toBeNull();
  expect(screen.getByText("Hent priser fra Sunset").hasAttribute("disabled")).toBe(true);
});
const flight = { exact: true, source: "https://deals.airhint.com/cheapest-deals/return/CPH/LIS/2", fetchedAt,
  rows: [{ depart: "2027-02-10", back: "2027-02-17", airline: "TAP", eur: 100 }] };
const rate = { amountEUR: 450.25, taxEUR: 10, nights: 7, label: "Double" };
const octorate = { source: "https://book.octorate.com/octobook/site/reservation/result.xhtml?lang=en&codice=787593&checkin=2027-02-10&checkout=2027-02-17&pax=2&children=0", fetchedAt, rate, stay: rate };

it("combines the cheapest exact return per adult with one Octorate stay, never a different city", async () => {
  const fetchPage = setup("Lisboa").mockResolvedValueOnce(Response.json(octorate))
    .mockResolvedValueOnce(Response.json({ ...flight, rows: [{ ...flight.rows[0], eur: 135 }, ...flight.rows] }))
    .mockResolvedValueOnce(Response.json(octorate)).mockResolvedValueOnce(Response.json(octorate));
  fireEvent.click(screen.getByText(/Hent hotelpris fra INT/));
  await screen.findByText(/450,25 EUR/);
  fireEvent.click(screen.getByText(/Hent flypriser/));
  expect(await screen.findByText(/Fly \+ hotel: 650,25 EUR/)).toBeTruthy();
  expect(JSON.parse(fetchPage.mock.calls[1][1].body).destinationQuery).toBe("Lissabon");
  fireEvent.click(screen.getByText(/Sammenlign hotelpriser/));
  fireEvent.click(screen.getByText(/Hent priser fra 1 sted$/));
  await screen.findByText(/1 af 1 gennemgået/);
  expect(screen.getAllByText(/Fly \+ hotel: 650,25 EUR/)).toHaveLength(2);
  fireEvent.change(screen.getByLabelText("Hotelområde"), { target: { value: "Rom" } });
  fireEvent.click(screen.getByText(/Hent priser fra \d+ steder/));
  await screen.findByText(/1 af \d+ gennemgået/);
  expect(screen.getAllByText(/Fly \+ hotel: 650,25 EUR/)).toHaveLength(1);
  fireEvent.click(screen.getByText("Stop søgning"));
});
it("requires an explicit DKK rate and confirmed nights, clears estimates on refresh and occupancy changes", async () => {
  const fetchPage = setup("Lissabon").mockResolvedValueOnce(Response.json(flight)).mockResolvedValueOnce(Response.json(sunset));
  fireEvent.click(screen.getByText(/Hent flypriser/));
  await screen.findByText(/100 EUR/);
  fireEvent.click(screen.getByText("Hent priser fra Sunset"));
  await screen.findByText("Alfa");
  const input = screen.getByLabelText("Din kurs (DKK pr. EUR)");
  for (const value of ["", "-1", "0", "7,5x"]) {
    fireEvent.change(input, { target: { value } });
    expect(screen.queryByText(/Fly \+ hotel:/)).toBeNull();
  }
  fireEvent.change(input, { target: { value: "7,5" } });
  expect(screen.getAllByText(/Fly \+ hotel:/)).toHaveLength(1);
  expect(screen.getByText(/Fly \+ hotel: 4.500 DKK/)).toBeTruthy();
  expect(fetchPage).toHaveBeenCalledTimes(2);
  fetchPage.mockResolvedValueOnce(Response.json(flight));
  fireEvent.click(screen.getByText(/Hent flypriser/));
  expect(screen.queryByText(/Fly \+ hotel:/)).toBeNull();
  await screen.findByText(/Fly \+ hotel:/);
  fireEvent.change(screen.getByLabelText("Antal voksne"), { target: { value: "3" } });
  expect(screen.queryByText(/Fly \+ hotel:/)).toBeNull();
});

it.each([
  { ...flight, exact: false },
  { ...flight, source: flight.source.replace("LIS", "PMI") },
  { ...flight, rows: [{ ...flight.rows[0], back: "2027-02-18" }] },
])("never adds an alternative or mismatched return to the stay", async data => {
  setup("Lisbon").mockResolvedValueOnce(Response.json(data)).mockResolvedValueOnce(Response.json(octorate));
  fireEvent.click(screen.getByText(/Hent flypriser/));
  await screen.findByText(/100 EUR/);
  fireEvent.click(screen.getByText(/Hent hotelpris fra INT/));
  await screen.findByText(/450,25 EUR/);
  expect(screen.queryByText(/Fly \+ hotel:/)).toBeNull();
});
it("aborts an old city request and does not retry when Sunset is busy", async () => {
  const fetchPage = setup("Verona").mockImplementationOnce(() => new Promise(() => {}))
    .mockResolvedValueOnce(new Response(null, { status: 429 }));
  fireEvent.click(screen.getByText("Hent priser fra Sunset"));
  fireEvent.change(screen.getByLabelText("Hotelby"), { target: { value: "hamburg" } });
  expect(fetchPage.mock.calls[0][1].signal.aborted).toBe(true);
  fireEvent.click(screen.getByText("Hent priser fra Sunset"));
  await screen.findByText(/Sunset er optaget/);
  expect(fetchPage).toHaveBeenCalledTimes(2);
  expect(JSON.parse(fetchPage.mock.calls[1][1].body).cityKey).toBe("hamburg");
  expect(screen.getByText(/Hent flypriser/)).toBeTruthy();
});
it("fetches both sources once for a Danish city alias and never starts the catalogue", async () => {
  const fetchPage = setup("Hamburg").mockImplementation(url => Promise.resolve(Response.json(
    url === "/api/flight-examples" ? { ...flight, source: flight.source.replace("LIS", "HAM") }
      : { ...sunset, source: SUNSET_CITIES.find(c => c.key === "hamburg")!.baseUrl })));
  const button = screen.getByText("Hent fly og hotel");
  fireEvent.click(button);
  fireEvent.click(button);
  await screen.findByLabelText("Din kurs (DKK pr. EUR)");
  expect(fetchPage.mock.calls.map(([url]) => url).sort()).toEqual(["/api/flight-examples", "/api/sunset-prices"]);
  for (const [, init] of fetchPage.mock.calls) expect(JSON.parse(init.body).destinationQuery).toBe("Hamborg");
  expect(screen.queryByText(/Hent hotelpris fra INT/)).toBeNull();
});

it("compares only confirmed stays, recalculating the winner without another request", async () => {
  const fetchPage = setup("Lisboa").mockResolvedValueOnce(Response.json(flight))
    .mockResolvedValueOnce(Response.json(sunset)).mockResolvedValueOnce(Response.json(octorate));
  fireEvent.click(screen.getByText("Hent fly og hotel"));
  const input = await screen.findByLabelText("Din kurs (DKK pr. EUR)");
  expect(await screen.findByText(/Billigste overslag: INT Lisboa Suites · 650,25 EUR/)).toBeTruthy();
  fireEvent.change(input, { target: { value: "7,5" } });
  expect(screen.getByText(/Billigste overslag: Alfa · 4.500 DKK/)).toBeTruthy();
  fireEvent.change(input, { target: { value: "6" } });
  expect(screen.getByText(/Billigste overslag: INT Lisboa Suites · 3.901,5 DKK/)).toBeTruthy();
  expect(fetchPage).toHaveBeenCalledTimes(3);
  fireEvent.change(screen.getByLabelText("Antal voksne"), { target: { value: "3" } });
  expect(screen.queryByText(/Billigste overslag/)).toBeNull();
});

it("rejects unrelated hotel sources and mismatched occupancy even with matching nights", async () => {
  setup("Lisbon").mockResolvedValueOnce(Response.json(flight))
    .mockResolvedValueOnce(Response.json({ ...sunset, source: SUNSET_CITIES[1].baseUrl }))
    .mockResolvedValueOnce(Response.json({ ...octorate, source: octorate.source.replace("pax=2", "pax=1") }));
  fireEvent.click(screen.getByText("Hent fly og hotel"));
  await screen.findByText("100 EUR");
  expect(screen.queryByLabelText("Din kurs (DKK pr. EUR)")).toBeNull();
  expect(screen.queryByText(/Billigste overslag|Fly \+ hotel:/)).toBeNull();
});

it("keeps independent results when Sunset is busy and cancels outstanding requests on a trip change", async () => {
  const fetchPage = setup("Lisbon").mockResolvedValueOnce(Response.json(flight))
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(Response.json(octorate));
  fireEvent.click(screen.getByText("Hent fly og hotel"));
  await screen.findByText(/Sunset er optaget/);
  expect(await screen.findByText(/Billigste overslag: INT/)).toBeTruthy();
  fetchPage.mockImplementation(() => new Promise(() => {}));
  fireEvent.click(screen.getByText("Hent fly og hotel"));
  expect(screen.queryByText(/Billigste overslag/)).toBeNull();
  fireEvent.change(screen.getByLabelText("Hotelby"), { target: { value: "copenhagen" } });
  expect(fetchPage).toHaveBeenCalledTimes(6);
  for (const [, init] of fetchPage.mock.calls.slice(3)) expect(init.signal.aborted).toBe(true);
  expect(screen.queryByText("Hent fly og hotel")).toBeNull();
  expect(screen.queryByText(/Hent flypriser/)).toBeNull();
  expect(screen.getByText("Hent priser fra Sunset")).toBeTruthy();
});

it("retains standalone flights outside the hotel list", () => {
  setup("Rom");
  expect(screen.getByText(/Hent flypriser/)).toBeTruthy();
  expect(screen.queryByText("Hent fly og hotel")).toBeNull();
});

it("only requests INT and flights for four adults in two rooms in Lisbon", async () => {
  const fetchPage = setup("Lisboa").mockResolvedValueOnce(Response.json(flight))
    .mockResolvedValueOnce(Response.json({ ...octorate, source: octorate.source.replace("pax=2", "pax=4") }));
  fireEvent.change(screen.getByLabelText("Antal voksne"), { target: { value: "4" } });
  fireEvent.change(screen.getByLabelText("Antal værelser"), { target: { value: "2" } });
  fireEvent.click(screen.getByText("Hent fly og hotel"));
  expect(await screen.findByText(/Billigste overslag: INT Lisboa Suites · 850,25 EUR/)).toBeTruthy();
  expect(fetchPage.mock.calls.map(([url]) => url)).toEqual(["/api/flight-examples", "/api/hotel-example"]);
});

it("shows a flight failure without losing a successful Sunset response", async () => {
  setup("Verona").mockResolvedValueOnce(Response.json({ ...flight, rows: [null] }))
    .mockResolvedValueOnce(Response.json({ ...sunset, source: SUNSET_CITIES[1].baseUrl }));
  fireEvent.click(screen.getByText("Hent fly og hotel"));
  expect(await screen.findByText(/AirHint kunne ikke læses/)).toBeTruthy();
  expect(screen.getByText("Alfa")).toBeTruthy();
  expect(screen.queryByText(/Billigste overslag/)).toBeNull();
});
