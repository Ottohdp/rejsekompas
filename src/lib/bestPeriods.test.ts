import { describe, it, expect } from "vitest";
import { findBestPeriods, seasonQualityOver } from "@/lib/bestPeriods";
import { SEASONS } from "@/lib/scoring";

describe("findBestPeriods", () => {
  it("returnerer kandidater rangeret med lavest costIndex først", () => {
    const res = findBestPeriods({
      destinationId: "phuket",
      baseDepartureDate: "2026-12-20",
      baseReturnDate: "2026-12-27",
      flexDays: 7,
    });
    expect(res.length).toBeGreaterThan(0);
    for (let i = 1; i < res.length; i++) {
      expect(res[i - 1].costIndex).toBeLessThanOrEqual(res[i].costIndex);
    }
  });

  it("straffer perioder med danske helligdage/skoleferier", () => {
    // Juleferie: 19. dec - 4. jan 2027. En rejse der starter 24. dec skal
    // have høj holiday/vacation faktor.
    const res = findBestPeriods({
      destinationId: "phuket",
      baseDepartureDate: "2026-12-24",
      baseReturnDate: "2026-12-31",
      flexDays: 0,
    });
    expect(res[0].factors.holiday).toBeGreaterThanOrEqual(0.5);
  });

  it("bevarer opholdets længde ved fleksibelt vindue", () => {
    const res = findBestPeriods({
      destinationId: "phuket",
      baseDepartureDate: "2027-03-15",
      baseReturnDate: "2027-03-22", // 7 nætter
      flexDays: 14,
    });
    for (const p of res) {
      expect(p.nights).toBe(7);
    }
  });

  it("flagger regntid for Thailand (juli) som inBadSeason", () => {
    const res = findBestPeriods({
      destinationId: "phuket",
      baseDepartureDate: "2026-07-15",
      baseReturnDate: "2026-07-22",
      flexDays: 0,
    });
    expect(res[0].inBadSeason).toBe(true);
  });

  it("bruger historiske priser når de er medgivet", () => {
    const res = findBestPeriods({
      destinationId: "phuket",
      baseDepartureDate: "2026-12-15",
      baseReturnDate: "2026-12-22",
      flexDays: 0,
      observed: [
        { departureDate: "2026-12-15", totalBasisDKK: 8000, fetchedAt: 1 },
        { departureDate: "2027-02-15", totalBasisDKK: 12000, fetchedAt: 2 },
      ],
    });
    // Desember (billigere) skal have lavere historical-faktor end marts.
    expect(res[0].factors.historical).not.toBeNull();
    expect(res[0].factors.historical).toBeLessThan(0.5);
  });

  it("returnerer null historical-faktor uden observerede priser", () => {
    const res = findBestPeriods({
      destinationId: "phuket",
      baseDepartureDate: "2026-12-15",
      baseReturnDate: "2026-12-22",
      flexDays: 0,
    });
    expect(res[0].factors.historical).toBeNull();
  });
});

describe("seasonQualityOver", () => {
  it("giver høj kvalitet i tørsæson for Thailand", () => {
    const profile = SEASONS["phuket"];
    expect(seasonQualityOver("2026-12-10", "2026-12-17", profile)).toBeCloseTo(1, 0);
  });

  it("giver lav kvalitet i regntid for Thailand", () => {
    const profile = SEASONS["phuket"];
    expect(seasonQualityOver("2026-07-10", "2026-07-17", profile)).toBeLessThan(0.4);
  });

  it("returnerer 0.5 for ukendt destination", () => {
    expect(seasonQualityOver("2026-06-10", "2026-06-17", undefined)).toBe(0.5);
  });
});
