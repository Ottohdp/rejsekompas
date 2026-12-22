import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ProposalCard } from "./ProposalCard";
import { defaultFormValues } from "@/components/search/defaults";
import { listDestinations, offersForDates } from "@/lib/mockOffers";
import { scoreAndRankTrip } from "@/lib/scoring";
import { formatDKK } from "@/lib/format";

const input = defaultFormValues;
const { flights, hotels } = offersForDates(input.departureDate, input.returnDate, "CPH");
const proposal = scoreAndRankTrip(input, listDestinations(), flights, hotels).proposals[0];
const withLinks = {
  ...proposal,
  flight: { ...proposal.flight, bookingUrl: "https://flights.test/offer" },
  hotel: { ...proposal.hotel, bookingUrl: "https://hotels.test/offer" },
};

it("labels demo results and hides every booking action even with plausible links", () => {
  const demo = { ...withLinks, isDemo: true };
  render(<ProposalCard proposal={demo} />);
  expect(screen.getByText(/ikke bookbart/i)).toBeTruthy();
  expect(screen.queryAllByRole("link")).toHaveLength(0);
  expect(screen.queryByRole("button", { name: /book nu/i })).toBeNull();
});

it("presents separate whole-party flight and hotel basis prices", () => {
  const { container } = render(<ProposalCard proposal={proposal} />);
  container.querySelector("details")!.open = true;
  expect(screen.getByText("Fly i alt").nextElementSibling?.textContent).toBe(formatDKK(proposal.flight.priceBasisDKKPerAdult * input.travelersAdults));
  expect(screen.getByText("Hotel i alt").nextElementSibling?.textContent).toBe(formatDKK(proposal.hotel.priceBasisDKKPerRoom * input.rooms));
});

const quote = { provider: "fixture", seller: "fixture", currency: "DKK" as const, adults: input.travelersAdults,
  groupAmountDKK: 1000, status: "indicative" as const, fetchedAt: Date.now() };
const observation = { ...withLinks, isDemo: false, priceStatus: "indicative" as const,
  fetchedAt: quote.fetchedAt, flight: { ...withLinks.flight, quote },
  hotel: { ...withLinks.hotel, quote: { ...quote, rooms: input.rooms } } };

it("shows separate provider links only for a recent provenance-valid observation", () => {
  const live = observation;
  render(<ProposalCard proposal={live} />);
  expect(screen.getByRole("link", { name: "Se fly hos udbyderen" }).getAttribute("href")).toBe(withLinks.flight.bookingUrl);
  expect(screen.getByRole("link", { name: "Se hotel hos udbyderen" }).getAttribute("href")).toBe(withLinks.hotel.bookingUrl);
});

it("does not render a missing provider link or a placeholder as a booking option", () => {
  const incomplete = { ...observation, flight: { ...observation.flight, bookingUrl: "" }, hotel: { ...observation.hotel, bookingUrl: "https://example.com/placeholder" } };
  render(<ProposalCard proposal={incomplete} />);
  expect(screen.queryAllByRole("link")).toHaveLength(0);
  expect(screen.getByText(/bookinglinks er ikke tilgængelige/i)).toBeTruthy();
});

it("hides stale or missing-provenance links", () => {
  const stale = { ...observation, fetchedAt: Date.now() - 600000 };
  const rendered = render(<ProposalCard proposal={stale} />);
  expect(screen.queryAllByRole("link")).toHaveLength(0);
  rendered.rerender(<ProposalCard proposal={{ ...withLinks, isDemo: false }} />);
  expect(screen.queryAllByRole("link")).toHaveLength(0);
  expect(screen.getByText(/ikke bookbart/i)).toBeTruthy();
});

it("preserves unknown extras, rather than silently dropping them", () => {
  const {container} = render(<ProposalCard proposal={{ ...observation, bagageDKKTotal: null, localTaxesDKKTotal: null }} />);
  container.querySelector("details")!.open = true;
  expect(screen.getByText("Bagage").nextElementSibling?.textContent).toBe("Ikke oplyst");
  expect(screen.getByText("Afgifter").nextElementSibling?.textContent).toBe("Ikke oplyst");
});
