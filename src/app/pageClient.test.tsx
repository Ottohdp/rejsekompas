import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import HomePage from "./pageClient";
import { defaultFormValues } from "@/components/search/defaults";
import { listDestinations, offersForDates } from "@/lib/mockOffers";
import { scoreAndRankTrip } from "@/lib/scoring";

afterEach(() => vi.unstubAllGlobals());

it("does not show an error or zero results before a visitor searches", () => {
  render(<HomePage />);
  expect(screen.queryAllByText(/data utilgængelige|viser 0 forslag/i)).toHaveLength(0);
});

it("invites the user to retry when the API fails", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
  const { container } = render(<HomePage />);
  fireEvent.submit(container.querySelector("form")!);
  expect((await screen.findByRole("alert")).textContent).toMatch(/prøv igen/i);
});

it("distinguishes no matches from an API failure", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ status: "data_utilgængelig", proposals: [] })));
  const { container } = render(<HomePage />);
  fireEvent.submit(container.querySelector("form")!);
  expect(await screen.findByText(/ingen forslag matcher/i)).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("switches between three layouts without resetting inputs or repeating the search", async () => {
  const input = defaultFormValues;
  const { flights, hotels } = offersForDates(input.departureDate, input.returnDate, input.fromAirportCode);
  const [proposal] = scoreAndRankTrip(input, listDestinations(), flights, hotels).proposals;
  const options = [
    { ...proposal, id: "high", isDemo: true, totalBasisDKK: 9000, hotel: { ...proposal.hotel, name: "Hotel Høj" } },
    { ...proposal, id: "low", isDemo: true, totalBasisDKK: 6000, hotel: { ...proposal.hotel, name: "Hotel Lav" } },
  ];
  const fetchSearch = vi.fn().mockResolvedValue(Response.json({ status: "ok", proposals: options }));
  vi.stubGlobal("fetch", fetchSearch);
  const { container } = render(<HomePage />);
  const destination = screen.getByPlaceholderText("fx Gran Canaria");
  expect(screen.getByText(/søg uden destinationsfilter/i)).toBeTruthy();
  fireEvent.change(destination, { target: { value: "Gran Canaria" } });
  fireEvent.submit(container.querySelector("form")!);
  expect(await screen.findByRole("heading", { name: "Sammenlign forslag" })).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /rejsegalleri/i }));
  expect(screen.getByRole("heading", { name: "Gå på opdagelse" })).toBeTruthy();
  expect(screen.getAllByRole("article")).toHaveLength(2);

  fireEvent.click(screen.getByRole("button", { name: /budgetoverblik/i }));
  expect(screen.getByRole("heading", { name: "Forslag efter pris" })).toBeTruthy();
  expect(screen.getAllByRole("article")[0].textContent).toContain("Hotel Lav");
  expect(screen.getAllByRole("meter")[0].getAttribute("max")).toBe(String(input.budgetBasisFlightHotelDKK));
  expect(screen.getAllByText(/ikke bookbart/i)).toHaveLength(2);
  expect(screen.queryAllByRole("link", { name: /hos udbyderen/i })).toHaveLength(0);
  expect(screen.getByPlaceholderText("fx Gran Canaria")).toBe(destination);
  expect((destination as HTMLInputElement).value).toBe("Gran Canaria");
  expect(fetchSearch).toHaveBeenCalledTimes(1);
});
