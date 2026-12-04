import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ProposalCard } from "./ProposalCard";
import { defaultFormValues } from "@/components/search/defaults";
import { listDestinations, offersForDates } from "@/lib/mockOffers";
import { scoreAndRankTrip } from "@/lib/scoring";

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

it("shows separate provider links for a non-demo result", () => {
  const live = { ...withLinks, isDemo: false };
  render(<ProposalCard proposal={live} />);
  expect(screen.getByRole("link", { name: "Se fly hos udbyderen" }).getAttribute("href")).toBe(withLinks.flight.bookingUrl);
  expect(screen.getByRole("link", { name: "Se hotel hos udbyderen" }).getAttribute("href")).toBe(withLinks.hotel.bookingUrl);
});

it("does not render a missing provider link or a placeholder as a booking option", () => {
  const incomplete = { ...proposal, isDemo: false, flight: { ...proposal.flight, bookingUrl: "" } };
  render(<ProposalCard proposal={incomplete} />);
  expect(screen.queryAllByRole("link")).toHaveLength(0);
  expect(screen.getByText(/bookinglinks er ikke tilgængelige/i)).toBeTruthy();
});
