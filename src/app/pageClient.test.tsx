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

it("lets visitors browse atlas leaves without changing the search until they choose one", () => {
  const fetchSearch = vi.fn();
  vi.stubGlobal("fetch", fetchSearch);
  render(<HomePage />);
  const query = screen.getByPlaceholderText("fx Gran Canaria") as HTMLInputElement;
  const budget = screen.getByLabelText(/samlet budget/i) as HTMLInputElement;
  fireEvent.change(budget, { target: { value: "12000" } });
  fireEvent.click(screen.getByRole("button", { name: /blad.*Lissabon/i }));
  expect(query.value).toBe("");
  fireEvent.click(screen.getByRole("button", { name: "Vælg Lissabon" }));
  expect(query.value).toBe("Lissabon");
  expect(budget.value).toBe("12000");
  expect(fetchSearch).not.toHaveBeenCalled();
});

it("keeps focus in the destination when a pending search finishes during editing", async () => {
  let finish!: (response: Response) => void;
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; })));
  const { container } = render(<HomePage />);
  fireEvent.submit(container.querySelector("form")!);
  const field = screen.getByPlaceholderText("fx Gran Canaria");
  field.focus();
  fireEvent.change(field, { target: { value: "Lissabon" } });
  finish(Response.json({ status: "ok", proposals: [] }));
  await screen.findByText(/ingen forslag matcher/i);
  expect(document.activeElement).toBe(field);
});

it("invites the user to retry when the API fails", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
  const { container } = render(<HomePage />);
  fireEvent.submit(container.querySelector("form")!);
  expect((await screen.findByRole("alert")).textContent).toMatch(/prøv igen/i);
});

it("keeps the form and explains which search date needs correcting", async () => {
  const message = "Returdatoen skal være efter afrejsedatoen.";
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ status: "error", error: message }, { status: 400 })));
  const { container } = render(<HomePage />);
  const field = screen.getByLabelText("Returdato") as HTMLInputElement;
  fireEvent.change(field, { target: { value: "2027-02-09" } });
  fireEvent.submit(container.querySelector("form")!);
  expect((await screen.findByRole("alert")).textContent).toBe(message);
  expect(field.value).toBe("2027-02-09");
});

it("distinguishes no matches from an API failure", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ status: "data_utilgængelig", proposals: [] })));
  const { container } = render(<HomePage />);
  fireEvent.submit(container.querySelector("form")!);
  expect(await screen.findByText(/ingen forslag matcher/i)).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("opens directly into the gallery workflow and keeps the ranked search results", async () => {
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
  expect(screen.queryByRole("group", { name: /vælg layout/i })).toBeNull();
  const destination = screen.getByPlaceholderText("fx Gran Canaria");
  expect(screen.getByText(/søg uden destinationsfilter/i)).toBeTruthy();
  fireEvent.change(destination, { target: { value: "Gran Canaria" } });
  fireEvent.submit(container.querySelector("form")!);
  expect(await screen.findByRole("heading", { name: "Gå på opdagelse" })).toBeTruthy();
  const cards = screen.getAllByRole("article");
  expect(cards).toHaveLength(2);
  expect(cards[0].textContent).toContain("Hotel Høj");
  expect(cards[0].textContent).toMatch(/6.000,00.*tilbage af basisbudgettet/);
  expect(cards[1].textContent).toMatch(/9.000,00.*tilbage af basisbudgettet/);
  expect(screen.getAllByText(/ikke et hotelbillede/i)).toHaveLength(2);
  expect(screen.getAllByText(/ikke bookbart/i)).toHaveLength(2);
  expect(screen.queryAllByRole("link", { name: /hos udbyderen/i })).toHaveLength(0);
  expect((destination as HTMLInputElement).value).toBe("Gran Canaria");
  expect(fetchSearch).toHaveBeenCalledTimes(1);
});
