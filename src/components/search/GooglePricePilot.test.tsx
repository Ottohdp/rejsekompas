import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Home from "@/app/page";
import HomePage from "@/app/pageClient";
import { isApishPilotEnabled } from "@/lib/apish/server";
import { defaultFormValues } from "./defaults";

vi.mock("@/lib/apish/server", () => ({ isApishPilotEnabled: vi.fn() }));

const fetchedAt = "2027-01-03T12:30:00Z";
const flightResults = {
  kind: "flights", fetchedAt,
  rows: [{ airline: "Eksempelfly", price: 220, stops: null, searchUrl: "https://www.google.com/travel/flights" }],
};

function mockFetch(servePilot: (body: { kind: string; cursor?: string; propertyToken?: string }) => Response | Promise<Response>) {
  const pilot = vi.fn(servePilot);
  vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) => {
    if (url === "/api/search") return Promise.resolve(Response.json({ status: "ok", proposals: [] }));
    if (url !== "/api/apish" || init?.method !== "POST" || !init.body) throw new Error(`Unexpected request: ${url}`);
    return Promise.resolve(pilot(JSON.parse(String(init.body))));
  }));
  return pilot;
}

afterEach(() => vi.unstubAllGlobals());

function openPilot(destination = "Rom") {
  render(<HomePage apishPilotEnabled />);
  fireEvent.change(screen.getByLabelText("Destination (by/land)"), { target: { value: destination } });
  fireEvent.click(screen.getByText(/Google via API\.SH/));
}

it("uses the server's pilot flag on the home page", () => {
  vi.mocked(isApishPilotEnabled).mockReturnValue(false);
  const { rerender } = render(<Home />);
  expect(screen.queryByText(/Google via API\.SH/)).toBeNull();
  vi.mocked(isApishPilotEnabled).mockReturnValue(true);
  rerender(<Home />);
  expect(screen.getByText(/Google via API\.SH/)).toBeTruthy();
});

it("is hidden by default and posts flight inputs only when the pilot's flight button is clicked", async () => {
  const pilot = mockFetch(() => Response.json(flightResults));
  const { rerender } = render(<HomePage />);
  expect(screen.queryByText(/Google via API\.SH/)).toBeNull();
  rerender(<HomePage apishPilotEnabled />);
  fireEvent.change(screen.getByLabelText("Destination (by/land)"), { target: { value: "Rom" } });
  fireEvent.click(screen.getByText(/Google via API\.SH/));
  fireEvent.click(screen.getByRole("button", { name: "Søg rejser" }));
  await screen.findByText(/ingen forslag matcher/i);
  expect(pilot).not.toHaveBeenCalled();

  const form = screen.getByRole("form", { name: "Søg efter fly og hotel" });
  fireEvent.click(within(form).getByRole("button", { name: "Søg flypriser" }));
  expect(pilot).toHaveBeenCalledExactlyOnceWith({
    kind: "flights", input: JSON.parse(JSON.stringify({ ...defaultFormValues, destinationQuery: "Rom" })),
  });
  expect(await screen.findByText("Eksempelfly")).toBeTruthy();
  expect(screen.getByText(/220\s*EUR/)).toBeTruthy();
  expect(screen.getByText(/antal stop ukendt/i)).toBeTruthy();
  expect(screen.getByText(/hentet/i).querySelector("time")?.dateTime).toBe(fetchedAt);
});

it("keeps independent loading, failure and empty results for flights and hotels", async () => {
  let finishFlights!: (response: Response) => void;
  const pilot = mockFetch(({ kind }) => kind === "flights"
    ? new Promise<Response>((resolve) => { finishFlights = resolve; })
    : Response.json({ kind: "hotels", fetchedAt, rows: [] }));
  openPilot();
  const flights = within(screen.getByRole("region", { name: "Flypriser" }));
  const hotels = within(screen.getByRole("region", { name: "Hotelpriser" }));
  const searchFlights = flights.getByRole("button", { name: "Søg flypriser" });
  const searchHotels = hotels.getByRole("button", { name: "Søg hotelpriser" });

  fireEvent.click(searchFlights);
  fireEvent.click(searchFlights);
  expect(searchFlights).toHaveProperty("disabled", true);
  expect(searchHotels).toHaveProperty("disabled", false);
  expect(flights.getByRole("status").textContent).toMatch(/henter flypriser/i);
  fireEvent.click(searchHotels);
  fireEvent.click(searchHotels);
  expect(searchHotels).toHaveProperty("disabled", true);
  expect(hotels.getByRole("status").textContent).toMatch(/henter hotelpriser/i);
  expect(pilot.mock.calls.map(([body]) => body.kind)).toEqual(["flights", "hotels"]);
  expect(pilot).toHaveBeenLastCalledWith({ kind: "hotels", input: expect.objectContaining({ destinationQuery: "Rom", rooms: 1 }) });
  expect(await hotels.findByText(/ingen hotelpriser fundet/i)).toBeTruthy();
  finishFlights(Response.json({ error: "invalid_input" }, { status: 400 }));
  expect((await flights.findByRole("alert")).textContent).toMatch(/tjek byen og dine søgevalg/i);
  expect(searchFlights).toHaveProperty("disabled", false);
  expect(hotels.queryByRole("alert")).toBeNull();
  expect(hotels.getByText(/ingen hotelpriser fundet/i)).toBeTruthy();
  expect(hotels.getByText(/hentet/i).querySelector("time")?.dateTime).toBe(fetchedAt);
});

it("fetches only the clicked hotel's review metadata and appends the next page", async () => {
  const firstReview = {
    id: "first", rating: 4.5, date: "2026-12-10", hasText: true, url: "https://www.google.com/maps?cid=1",
    author: "Do not display this author", text: "Do not display this text",
  };
  let finishNext!: (response: Response) => void;
  const pilot = mockFetch(({ kind, cursor, propertyToken }) => {
    if (kind === "hotels") return Response.json({ kind, fetchedAt, rows: [
      { name: "Hotel Eksempel", nightlyPrice: null, rating: null, reviewCount: null, propertyToken: "hotel-a", url: null },
      { name: "Hotel Sol", nightlyPrice: 75.5, rating: 4.1, reviewCount: 27, propertyToken: "hotel-b", url: null },
      { name: "Hotel Uden", nightlyPrice: null, rating: null, reviewCount: null, propertyToken: null, url: null },
    ] });
    if (propertyToken === "hotel-b") return Response.json({ kind, rows: [], nextCursor: null, rating: null, reviewCount: null });
    if (cursor) return new Promise<Response>((resolve) => { finishNext = resolve; });
    return Response.json({ kind, rows: [firstReview], nextCursor: "next-page", rating: 4.6, reviewCount: 35 });
  });
  openPilot();
  fireEvent.click(screen.getByRole("button", { name: "Søg hotelpriser" }));
  const hotel = (name: string) => within(screen.getByText(name).closest("li")!);
  await screen.findByText("Hotel Eksempel");
  expect(pilot).toHaveBeenCalledTimes(1);
  expect(hotel("Hotel Eksempel").getByText(/pris pr\. nat ukendt/i)).toBeTruthy();
  expect(hotel("Hotel Eksempel").getByText(/bedømmelse ukendt.*antal anmeldelser ukendt/i)).toBeTruthy();
  expect(hotel("Hotel Sol").getByText(/fra 75,5\s*EUR pr\. nat/i)).toBeTruthy();
  expect(hotel("Hotel Uden").queryByRole("button", { name: "Se anmeldelser" })).toBeNull();

  fireEvent.click(hotel("Hotel Eksempel").getByRole("button", { name: "Se anmeldelser" }));
  expect(pilot).toHaveBeenLastCalledWith({ kind: "reviews", propertyToken: "hotel-a" });
  const more = await hotel("Hotel Eksempel").findByRole("button", { name: "Flere anmeldelser" });
  expect(hotel("Hotel Eksempel").getByText(/4,5 af 5/)).toBeTruthy();
  expect(hotel("Hotel Eksempel").getByText(/4,6 af 5.*35 anmeldelser/)).toBeTruthy();
  expect(hotel("Hotel Eksempel").getByText(/10\.12\.2026/).getAttribute("datetime")).toBe(firstReview.date);
  expect(hotel("Hotel Eksempel").getByText(/tekst findes hos google/i)).toBeTruthy();
  expect(hotel("Hotel Eksempel").getByRole("link", { name: "Se anmeldelse hos Google" }).getAttribute("href")).toBe(firstReview.url);
  expect(screen.queryByText(/do not display/i)).toBeNull();

  fireEvent.click(more);
  fireEvent.click(more);
  expect(pilot).toHaveBeenCalledTimes(3);
  expect(pilot).toHaveBeenLastCalledWith({ kind: "reviews", propertyToken: "hotel-a", cursor: "next-page" });
  fireEvent.click(hotel("Hotel Sol").getByRole("button", { name: "Se anmeldelser" }));
  expect(await hotel("Hotel Sol").findByText(/ingen anmeldelser fundet/i)).toBeTruthy();
  expect(hotel("Hotel Eksempel").getByText(/4,5 af 5/)).toBeTruthy();
  finishNext(Response.json({ kind: "reviews", rows: [
    firstReview, { id: "second", rating: null, date: null, hasText: false, url: null },
  ], nextCursor: null, rating: null, reviewCount: null }));
  await hotel("Hotel Eksempel").findByText(/ingen anmeldelsestekst oplyst/i);
  expect(hotel("Hotel Eksempel").getAllByText(/4,5 af 5/)).toHaveLength(1);
  expect(hotel("Hotel Eksempel").getByText(/bedømmelse ukendt.*dato ukendt/i)).toBeTruthy();
  expect(hotel("Hotel Eksempel").getByText(/4,6 af 5.*35 anmeldelser/)).toBeTruthy();
  expect(hotel("Hotel Eksempel").queryByRole("button", { name: "Flere anmeldelser" })).toBeNull();
});

it("explains why searches are disabled until a city, fixed dates and one room are selected", () => {
  const pilot = mockFetch(() => Response.json(flightResults));
  openPilot("   ");
  const expectGate = (message: RegExp) => {
    expect(screen.getByText(message)).toBeTruthy();
    for (const name of ["Søg flypriser", "Søg hotelpriser"]) {
      const button = screen.getByRole("button", { name });
      expect(button).toHaveProperty("disabled", true);
      fireEvent.click(button);
    }
  };
  expectGate(/indtast en by/i);
  fireEvent.change(screen.getByLabelText("Destination (by/land)"), { target: { value: "Rom" } });
  fireEvent.click(screen.getByRole("button", { name: "Fleksibel søgning" }));
  expectGate(/vælg faste datoer/i);
  fireEvent.click(screen.getByRole("button", { name: "Faste datoer" }));
  fireEvent.change(screen.getByLabelText("Returdato"), { target: { value: "" } });
  expectGate(/senere returdato/i);
  fireEvent.change(screen.getByLabelText("Returdato"), { target: { value: defaultFormValues.returnDate } });
  fireEvent.click(screen.getByText("Flere søgevalg"));
  fireEvent.change(screen.getByLabelText("Antal værelser"), { target: { value: "2" } });
  expectGate(/vælg ét værelse/i);
  expect(pilot).not.toHaveBeenCalled();
});

it("discards dated results and ignores a pending result from a previous party", async () => {
  let finishHotel!: (response: Response) => void;
  const pilot = mockFetch(({ kind }) => kind === "hotels"
    ? new Promise<Response>((resolve) => { finishHotel = resolve; })
    : Response.json(flightResults));
  openPilot();
  fireEvent.click(screen.getByRole("button", { name: "Søg flypriser" }));
  expect(await screen.findByText("Eksempelfly")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Returdato"), { target: { value: "2027-02-19" } });
  expect(screen.queryByText("Eksempelfly")).toBeNull();
  expect(pilot).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole("button", { name: "Søg hotelpriser" }));
  fireEvent.click(screen.getByText("Flere søgevalg"));
  fireEvent.change(screen.getByLabelText("Antal voksne"), { target: { value: "3" } });
  expect(screen.getByRole("button", { name: "Søg hotelpriser" })).toHaveProperty("disabled", false);
  await act(async () => finishHotel(Response.json({ kind: "hotels", fetchedAt, rows: [
    { name: "Gammelt hotel", nightlyPrice: 75, rating: null, reviewCount: null, propertyToken: "old", url: null },
  ] })));
  expect(screen.queryByText("Gammelt hotel")).toBeNull();
  expect(pilot).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole("button", { name: "Søg flypriser" }));
  expect(pilot).toHaveBeenLastCalledWith({ kind: "flights", input: expect.objectContaining({ travelersAdults: 3, returnDate: "2027-02-19" }) });
  expect(await screen.findByText("Eksempelfly")).toBeTruthy();
});

it("clears only flight results when the direct-flight filter changes", async () => {
  const pilot = mockFetch(({ kind }) => Response.json(kind === "flights" ? flightResults : { kind, fetchedAt, rows: [] }));
  openPilot();
  fireEvent.click(screen.getByRole("button", { name: "Søg flypriser" }));
  fireEvent.click(screen.getByRole("button", { name: "Søg hotelpriser" }));
  expect(await screen.findByText("Eksempelfly")).toBeTruthy();
  expect(await screen.findByText(/ingen hotelpriser fundet/i)).toBeTruthy();
  fireEvent.click(screen.getByText("Flere søgevalg"));
  fireEvent.click(screen.getByRole("checkbox", { name: /direkte fly/i }));
  expect(screen.queryByText("Eksempelfly")).toBeNull();
  expect(screen.getByText(/ingen hotelpriser fundet/i)).toBeTruthy();
  expect(pilot).toHaveBeenCalledTimes(2);
});

it("calculates only an indicative group example after both independently requested results", async () => {
  const pilot = mockFetch(({ kind }) => Response.json(kind === "flights" ? flightResults : {
    kind, fetchedAt, rows: [
      { name: "Uden pris", nightlyPrice: null, rating: null, reviewCount: null, propertyToken: null, url: null },
      { name: "Hotel Eksempel", nightlyPrice: 75.5, rating: null, reviewCount: null, propertyToken: null, url: null },
    ],
  }));
  openPilot();
  fireEvent.click(screen.getByRole("button", { name: "Søg flypriser" }));
  await screen.findByText("Eksempelfly");
  expect(screen.queryByRole("region", { name: "Vejledende budgetoverslag" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Søg hotelpriser" }));
  const summary = within(await screen.findByRole("region", { name: "Vejledende budgetoverslag" }));
  expect(summary.getByText(/2 voksne.*1 værelse.*7 nætter/)).toBeTruthy();
  expect(summary.getByText(/ca\. 5\.584 DKK/i)).toBeTruthy();
  expect(summary.getByText(/inden for budgettet i regneeksemplet/i)).toBeTruthy();
  expect(summary.getByText(/ikke et rejsetilbud/i)).toBeTruthy();
  expect(summary.getByText(/ikke en live betalingskurs/i)).toBeTruthy();
  expect(summary.queryByRole("link", { name: /book/i })).toBeNull();
  expect(pilot).toHaveBeenCalledTimes(2);
  fireEvent.change(screen.getByLabelText("Samlet budget (kr.)"), { target: { value: "5000" } });
  expect(summary.getByText(/over budgettet i regneeksemplet/i)).toBeTruthy();
  expect(pilot).toHaveBeenCalledTimes(2);
  fireEvent.change(screen.getByLabelText("Returdato"), { target: { value: "2027-02-19" } });
  expect(screen.queryByRole("region", { name: "Vejledende budgetoverslag" })).toBeNull();
});

it("does not turn a missing hotel price into a zero cost", async () => {
  mockFetch(({ kind }) => Response.json(kind === "flights" ? flightResults : {
    kind, fetchedAt, rows: [
      { name: "Uden pris", nightlyPrice: null, rating: null, reviewCount: null, propertyToken: null, url: null },
    ],
  }));
  openPilot();
  fireEvent.click(screen.getByRole("button", { name: "Søg flypriser" }));
  fireEvent.click(screen.getByRole("button", { name: "Søg hotelpriser" }));
  expect(await screen.findByText(/mangler sammenlignelige startpriser/i)).toBeTruthy();
  expect(screen.queryByRole("region", { name: "Vejledende budgetoverslag" })).toBeNull();
});
