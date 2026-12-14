import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SUNSET_CITIES } from "@/lib/sunsetHotels";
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

it("selects all nine Sunset cities, fetches on click and resets when occupancy changes", async () => {
  const fetchPage = setup().mockResolvedValue(Response.json(sunset));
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
const octorate = { source: "https://book.octorate.com/", fetchedAt, rate, stay: rate };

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
  expect(screen.queryByText(/Hent flypriser/)).toBeNull();
});
