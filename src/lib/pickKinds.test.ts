import { describe, expect, it } from "vitest";
import { compareHotelRatings, pickTopKinds } from "./pickKinds";
import type { TripProposal } from "@/lib/types";

function proposal(overrides: {
  score?: number;
  totalBasisDKK?: number;
  rating?: number;
  reviewCount?: number;
} = {}): TripProposal {
  const { score = 0, totalBasisDKK = 1000, rating = 4, reviewCount = 10 } = overrides;
  return {
    score,
    totalBasisDKK,
    hotel: { rating, reviewCount },
  } as unknown as TripProposal;
}

describe("compareHotelRatings", () => {
  it("orders by rating descending when both have reviews", () => {
    const a = proposal({ rating: 4.5, reviewCount: 100 });
    const b = proposal({ rating: 4.8, reviewCount: 10 });
    expect(compareHotelRatings(a, b)).toBeGreaterThan(0);
    expect(compareHotelRatings(b, a)).toBeLessThan(0);
  });

  it("falls back to review count when the ratings tie", () => {
    const a = proposal({ rating: 4.5, reviewCount: 10 });
    const b = proposal({ rating: 4.5, reviewCount: 99 });
    expect(compareHotelRatings(a, b)).toBeGreaterThan(0);
  });

  it("ranks a reviewed hotel above one with no reviews", () => {
    const reviewed = proposal({ rating: 1.0, reviewCount: 1 });
    const unreviewed = proposal({ rating: 5.0, reviewCount: 0 });
    expect(compareHotelRatings(unreviewed, reviewed)).toBeGreaterThan(0);
  });

  it("treats two reviewless hotels as a rating tie", () => {
    const a = proposal({ rating: 4.5, reviewCount: 0 });
    const b = proposal({ rating: 2.0, reviewCount: 0 });
    expect(compareHotelRatings(a, b)).toBe(0);
  });
});

describe("pickTopKinds", () => {
  it("returns all null for an empty list", () => {
    expect(pickTopKinds([])).toEqual({ topMatch: null, bestHotel: null, cheapest: null });
  });

  it("returns all null when given nothing", () => {
    expect(pickTopKinds(undefined as never)).toEqual({
      topMatch: null, bestHotel: null, cheapest: null,
    });
  });

  it("picks the highest score as topMatch", () => {
    const low = proposal({ score: 40, totalBasisDKK: 1000 });
    const high = proposal({ score: 90, totalBasisDKK: 3000 });
    const mid = proposal({ score: 60, totalBasisDKK: 2000 });

    expect(pickTopKinds([low, high, mid]).topMatch).toBe(high);
  });

  it("picks the cheapest by totalBasisDKK", () => {
    const expensive = proposal({ totalBasisDKK: 3000, score: 90 });
    const cheap = proposal({ totalBasisDKK: 800, score: 10 });
    const mid = proposal({ totalBasisDKK: 1500, score: 50 });

    expect(pickTopKinds([expensive, cheap, mid]).cheapest).toBe(cheap);
  });

  it("ignores hotels with no reviews when picking bestHotel", () => {
    const unreviewedButShiny = proposal({ rating: 5.0, reviewCount: 0, score: 99 });
    const modestButReviewed = proposal({ rating: 4.2, reviewCount: 30, score: 20 });

    expect(pickTopKinds([unreviewedButShiny, modestButReviewed]).bestHotel)
      .toBe(modestButReviewed);
  });

  it("returns bestHotel null when no hotel has reviews", () => {
    const a = proposal({ rating: 5.0, reviewCount: 0 });
    const b = proposal({ rating: 4.0, reviewCount: 0 });

    expect(pickTopKinds([a, b]).bestHotel).toBeNull();
  });

  it("keeps the three picks independent of each other", () => {
    const topScore = proposal({ score: 99, totalBasisDKK: 5000, rating: 3.0, reviewCount: 5 });
    const bestHotel = proposal({ score: 10, totalBasisDKK: 4000, rating: 4.9, reviewCount: 500 });
    const cheapest = proposal({ score: 50, totalBasisDKK: 500, rating: 4.0, reviewCount: 50 });

    const picks = pickTopKinds([topScore, bestHotel, cheapest]);
    expect(picks.topMatch).toBe(topScore);
    expect(picks.bestHotel).toBe(bestHotel);
    expect(picks.cheapest).toBe(cheapest);
  });

  it("does not mutate the input array", () => {
    const a = proposal({ score: 10, totalBasisDKK: 3000 });
    const b = proposal({ score: 90, totalBasisDKK: 1000 });
    const input = [a, b];

    pickTopKinds(input);

    expect(input).toEqual([a, b]);
  });
});
