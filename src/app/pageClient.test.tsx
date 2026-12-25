import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import HomePage from "./pageClient";
import { defaultFormValues } from "@/components/search/defaults";
import { listDestinations, offersForDates } from "@/lib/mockOffers";
import { scoreAndRankTrip } from "@/lib/scoring";

afterEach(() => { vi.unstubAllGlobals(); window.localStorage.clear(); });

it("blocks the search and explains itself when every travel type is deselected", async () => {
  const fetchSearch = vi.fn();
  vi.stubGlobal("fetch", fetchSearch);
  render(<HomePage />);
  const submit = screen.getByRole("button", { name: /søg rejser/i });
  // Submit button is enabled with default travelTypes
  expect(submit).not.toHaveProperty("disabled", true);

  // Chips toggle: only "Strand/sol" is active by default. Deselect it to end with none.
  const chips = screen.getAllByRole("button").filter((b) =>
    /strand\/sol|city break|all-inclusive|familie|romantik/i.test(b.textContent ?? "")
  );
  expect(chips.length).toBe(5);
  fireEvent.click(chips.find((c) => c.textContent === "Strand/sol")!);
  await Promise.resolve();

  // Now every travel type is deselected → button disabled, submit triggers no fetch
  expect(submit).toHaveProperty("disabled", true);
  fireEvent.submit(document.querySelector("form")!);
  expect(fetchSearch).not.toHaveBeenCalled();
  expect(screen.getByText("Vælg mindst én rejsetype.")).toBeTruthy();
});

it("does not show an error or zero results before a visitor searches", () => {
  render(<HomePage />);
  expect(screen.queryAllByText(/data utilgængelige|viser 0 forslag/i)).toHaveLength(0);
});

it("presents the direct search without a destination atlas", () => {
  render(<HomePage />);
  expect(screen.queryByRole("region", { name: "Rejseatlas" })).toBeNull();
  expect(screen.getByRole("heading", { level: 1, name: "Find din næste rejse." })).toBeTruthy();
  expect(screen.getByLabelText(/destination/i)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Søg rejser" })).toBeTruthy();
});

it("keeps focus in the destination when a pending search finishes during editing", async () => {
  let finish!: (response: Response) => void;
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; })));
  const { container } = render(<HomePage />);
  const field = screen.getByPlaceholderText("fx Gran Canaria");
  fireEvent.change(field, { target: { value: "Gran Canaria" } });
  fireEvent.submit(container.querySelector("form")!);
  fireEvent.submit(container.querySelector("form")!);
  expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
  field.focus();
  fireEvent.change(field, { target: { value: "Lissabon" } });
  finish(Response.json({ status: "ok", proposals: [] }));
  await screen.findByText(/ingen forslag matcher/i);
  expect(document.activeElement).toBe(field);
  expect(screen.getByText(/CPH → Gran Canaria/)).toBeTruthy();
  expect(screen.getByText(/Søgevalg ændret/)).toBeTruthy();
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
  expect(field.getAttribute("aria-invalid")).toBe("true");
  expect(vi.mocked(fetch)).not.toHaveBeenCalled();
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
    { ...proposal, id: "high", isDemo: true, totalBasisDKK: 9000, hotel: { ...proposal.hotel, name: "Hotel Høj", rating: 9.9, reviewCount: 0 } },
    { ...proposal, id: "low", isDemo: true, totalBasisDKK: 6000, hotel: { ...proposal.hotel, name: "Hotel Lav", rating: 8, reviewCount: 42 } },
  ];
  const fetchSearch = vi.fn().mockImplementation((url: string) => {
    if (url.includes("/api/search-history")) {
      return Promise.resolve(
        Response.json({ destinationId: "", entries: [], trend: { firstPrice: null, lastPrice: null, change: null, entries: [] } })
      );
    }
    return Promise.resolve(Response.json({ status: "ok", proposals: options }));
  });
  vi.stubGlobal("fetch", fetchSearch);
  const { container } = render(<HomePage />);
  expect(screen.queryByRole("group", { name: /vælg layout/i })).toBeNull();
  const destination = screen.getByPlaceholderText("fx Gran Canaria");
  expect(screen.getByText(/søg uden destinationsfilter/i)).toBeTruthy();
  fireEvent.change(destination, { target: { value: "Gran Canaria" } });
  fireEvent.submit(container.querySelector("form")!);
  expect(await screen.findByRole("heading", { name: "Rejseforslag" })).toBeTruthy();
  const cards = screen.getAllByRole("article");
  expect(cards).toHaveLength(2);
  expect(cards[0].textContent).toContain("Hotel Høj");
  expect(cards[0].textContent).toMatch(/6.000,00.*tilbage af basisbudgettet/);
  expect(cards[1].textContent).toMatch(/9.000,00.*tilbage af basisbudgettet/);
  expect(screen.getAllByText(/ikke et hotelbillede/i)).toHaveLength(2);
  expect(screen.getAllByText(/ikke bookbart/i)).toHaveLength(2);
  expect(screen.queryAllByRole("link", { name: /hos udbyderen/i })).toHaveLength(0);
  const sort = screen.getByRole("combobox", { name: "Sortér forslag" });
  fireEvent.change(sort, { target: { value: "price" } });
  expect(screen.getAllByRole("article")[0].textContent).toContain("Hotel Lav");
  fireEvent.change(sort, { target: { value: "rating" } });
  expect(screen.getAllByRole("article")[0].textContent).toContain("Hotel Lav");
  expect(screen.getAllByRole("article")[0].textContent).toContain("Bedst anmeldt hotel");
  fireEvent.change(sort, { target: { value: "match" } });
  expect(screen.getAllByRole("article")[0].textContent).toContain("Hotel Høj");
  expect((destination as HTMLInputElement).value).toBe("Gran Canaria");
  fireEvent.click(screen.getAllByRole("button", { name: "Gem forslag" })[0]);
  fireEvent.click(screen.getByRole("button", { name: /Gemte/ }));
  expect(screen.getByText(/Tidligere basispris/)).toBeTruthy();
  expect(screen.getByText(/^2 voksne · 1 værelse$/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Forslag" }));
  expect(screen.getAllByRole("button", { name: "Gemt ✓" })).toHaveLength(1);
  // 1 search-kald (ikke prishistorik)
  const searchCalls = fetchSearch.mock.calls.filter((c) => {
    const url = String(c[0]);
    return url.includes("/api/search") && !url.includes("/api/search-history");
  });
  expect(searchCalls.length).toBe(1);
});

it("lets visitors discover an illustrated destination without making a search call", async () => {
  const fetchSearch = vi.fn();
  vi.stubGlobal("fetch", fetchSearch);
  render(<HomePage />);
  fireEvent.click(screen.getByRole("button", { name: "Opdag" }));
  expect(screen.getByRole("region", { name: "Rejseatlas" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Blad 7: Krabi" }));
  fireEvent.click(screen.getByRole("button", { name: /Vælg Krabi/ }));
  expect((screen.getByPlaceholderText("fx Gran Canaria") as HTMLInputElement).value).toBe("Krabi");
  expect(fetchSearch).not.toHaveBeenCalled();
});

it("keeps the active search draft when switching between views", () => {
  render(<HomePage />);
  const field = screen.getByPlaceholderText("fx Gran Canaria") as HTMLInputElement;
  fireEvent.change(field, { target: { value: "Tenerife" } });
  fireEvent.click(screen.getByRole("button", { name: "Gemte" }));
  expect(screen.getByRole("heading", { name: "Gemte rejser" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Søg" }));
  expect(field.value).toBe("Tenerife");
});
