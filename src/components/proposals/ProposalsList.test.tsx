import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { listDestinations, offersForDates } from "@/lib/mockOffers";
import { scoreAndRankTrip } from "@/lib/scoring";
import { defaultFormValues } from "@/components/search/defaults";
import ProposalsList from "./ProposalsList";

const values = defaultFormValues;
const { flights, hotels } = offersForDates(values.departureDate, values.returnDate, values.fromAirportCode);
const [base] = scoreAndRankTrip(values, listDestinations(), flights, hotels).proposals;
const propositions = Array.from({ length: 4 }, (_, i) => ({
  ...base, id: `test-${i}`, isDemo: true, totalBasisDKK: 10000 - i * 100,
  bagageDKKTotal: null, transferDKKTotal: null,
  hotel: { ...base.hotel, name: `Hotel ${i}`, rating: 10 - i, reviewCount: 20, beachDistanceKm: i },
  flight: { ...base.flight, direct: i === 0, bookingUrl: "https://example.net/fake" },
}));
afterEach(() => vi.unstubAllGlobals());

it("selects up to three options locally, preserves choices through filtering and sorting and clears them", () => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  render(<ProposalsList proposals={propositions} budget={15000} />);
  const buttons = screen.getAllByRole("checkbox", { name: /Sammenlign Hotel/ });
  expect(buttons).toHaveLength(4);
  expect(screen.queryByRole("region", { name: "Sammenlign dine forslag" })).toBeNull();
  fireEvent.click(buttons[0]); fireEvent.click(buttons[1]); fireEvent.click(buttons[2]);
  expect(buttons[3]).toHaveProperty("disabled", true);
  expect((buttons[0] as HTMLInputElement).checked).toBe(true);
  const comparison = screen.getByRole("region", { name: "Sammenlign dine forslag" });
  expect(within(comparison).getAllByRole("columnheader")).toHaveLength(4);
  expect(within(comparison).getByText("Hotel 0")).toBeTruthy();
  expect(within(comparison).queryByText("Hotel 3")).toBeNull();
  expect(within(comparison).getAllByText(/ikke bookbart/)).toHaveLength(3);
  expect(within(comparison).getAllByText("Ikke oplyst").length).toBeGreaterThan(0);
  expect(within(comparison).queryAllByRole("link")).toHaveLength(0);
  fireEvent.change(screen.getByRole("combobox", { name: "Sortér forslag" }), { target: { value: "price" } });
  expect(within(comparison).getByText("Hotel 0")).toBeTruthy();
  fireEvent.click(screen.getByRole("checkbox", { name: "Direkte fly" }));
  expect(screen.getAllByRole("article")).toHaveLength(1);
  expect(within(comparison).getByText("Hotel 1")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Ryd sammenligning" }));
  expect(screen.queryByRole("region", { name: "Sammenlign dine forslag" })).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
});
