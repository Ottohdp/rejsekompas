// Helligdags- og feriekalender for prisskattingsmodellen.
//
// Dækker:
// - Danske officielle helligdage (mange giver høje flypriser)
// - Thailands officielle helligdage (mange = lokal peak)
// - Danske skoleferier (jul, påske, forår, efterår, sommer)
// - Thai tørsæson vs. regnsæson (allerede i scoring.ts, men her med datoer)
//
// Bruges til at beregne et "relativ prisniveau" (0-1) for en dato,
// hvor 1 = meget dyr (helligdag/skoleferie/weekend) og 0 = billig.

export type HolidayType = "public" | "school" | "seasonal" | "peak";

export type HolidayPeriod = {
  start: string; // YYYY-MM-DD
  end: string;   // YYYY-MM-DD
  type: HolidayType;
  label: string;
  weight: number; // 0-1, hvor meget dette påvirker prisen
};

// ---------------------------------------------------------------------------
// Danske helligdage og skoleferier (2026-2027)
// ---------------------------------------------------------------------------

export const DANISH_HOLIDAYS: HolidayPeriod[] = [
  // 2026
  { start: "2026-02-16", end: "2026-02-17", type: "public", label: "Fastelavn", weight: 0.3 },
  { start: "2026-04-02", end: "2026-04-05", type: "public", label: "Påske", weight: 0.7 },
  { start: "2026-05-14", end: "2026-05-14", type: "public", label: "Pinse", weight: 0.5 },
  { start: "2026-05-01", end: "2026-05-01", type: "public", label: "Store Dag", weight: 0.2 },
  // Danskeren rejser ofte i juni
  { start: "2026-06-01", end: "2026-06-15", type: "peak", label: "Juni-peak (dansker rejser)", weight: 0.5 },
  // Sommerferie
  { start: "2026-06-22", end: "2026-08-30", type: "school", label: "Sommerferie 2026", weight: 0.7 },
  // Efterårsferie
  { start: "2026-10-26", end: "2026-11-02", type: "school", label: "Efterårsferie 2026", weight: 0.4 },
  // Juleferie
  { start: "2026-12-21", end: "2027-01-03", type: "school", label: "Juleferie 2026/27", weight: 0.9 },
  // Nytår
  { start: "2027-01-01", end: "2027-01-01", type: "public", label: "Nytår", weight: 0.5 },
  // 2027
  { start: "2027-02-15", end: "2027-02-16", type: "public", label: "Fastelavn 2027", weight: 0.3 },
  { start: "2027-03-28", end: "2027-03-31", type: "public", label: "Påske 2027", weight: 0.7 },
  { start: "2027-05-31", end: "2027-05-31", type: "public", label: "Store Dag 2027", weight: 0.2 },
  { start: "2027-06-02", end: "2027-06-04", type: "public", label: "Pinse 2027", weight: 0.5 },
  { start: "2027-06-01", end: "2027-06-15", type: "peak", label: "Juni-peak 2027", weight: 0.5 },
  { start: "2027-06-21", end: "2027-08-29", type: "school", label: "Sommerferie 2027", weight: 0.7 },
];

// ---------------------------------------------------------------------------
// Thailands helligdage (mange = lokal peak, flere rejsende = højere priser)
// ---------------------------------------------------------------------------

export const THAI_HOLIDAYS: HolidayPeriod[] = [
  // 2026
  { start: "2026-01-01", end: "2026-01-01", type: "public", label: "Nytår (Thailand)", weight: 0.2 },
  { start: "2026-04-13", end: "2026-04-15", type: "public", label: "Songkran (vandsnydning)", weight: 0.8 },
  { start: "2026-05-01", end: "2026-05-01", type: "public", label: "Store Dag (Thailand)", weight: 0.2 },
  { start: "2026-05-01", end: "2026-05-15", type: "public", label: "Dronekongens fødselsdag", weight: 0.3 },
  { start: "2026-06-03", end: "2026-06-03", type: "public", label: "Konningens fødselsdag", weight: 0.4 },
  { start: "2026-10-23", end: "2026-10-25", type: "public", label: "Kongens fødselsdag", weight: 0.4 },
  { start: "2026-12-31", end: "2027-01-01", type: "public", label: "Nytår (Thailand)", weight: 0.6 },
  // 2027
  { start: "2027-01-01", end: "2027-01-01", type: "public", label: "Nytår 2027", weight: 0.2 },
  { start: "2027-04-13", end: "2027-04-15", type: "public", label: "Songkran 2027", weight: 0.8 },
  { start: "2027-05-01", end: "2027-05-15", type: "public", label: "Store Dag 2027", weight: 0.2 },
  { start: "2027-06-03", end: "2027-06-03", type: "public", label: "Dronekongens fødselsdag 2027", weight: 0.4 },
];

// ---------------------------------------------------------------------------
// Thai tørsæson (dyrere) vs. regnsæson (billigere)
// ---------------------------------------------------------------------------

export const THAI_SEASON: HolidayPeriod[] = [
  // Tørsæson (nov-marts): peak turistsæson, højere priser
  { start: "2026-11-01", end: "2027-03-31", type: "seasonal", label: "Thai tørsæson (peak)", weight: 0.4 },
  // Regnsæson (juni-okt): lavsæson, billigere
  { start: "2026-06-01", end: "2026-10-31", type: "seasonal", label: "Thai regnsæson (lav)", weight: -0.3 },
];

// ---------------------------------------------------------------------------
// Aggregator
// ---------------------------------------------------------------------------

export function getAllPeriods(destinationId?: string): HolidayPeriod[] {
  const base = [...DANISH_HOLIDAYS, ...THAI_HOLIDAYS];
  if (destinationId && destinationId.startsWith("koh_samui") ||
      destinationId === "phuket" || destinationId === "bangkok" ||
      destinationId === "krabi" || destinationId === "chiang_mai" ||
      destinationId === "hua_hin" || destinationId === "pattaya") {
    return [...base, ...THAI_SEASON];
  }
  return base;
}

/**
 * Beregn en relativ prisvægt for en given dato (YYYY-MM-DD).
 * Returnerer 0-1 hvor 0 = billigst, 1 = dyrest.
 */
export function datePriceWeight(date: string, destinationId?: string): number {
  const allPeriods = getAllPeriods(destinationId);
  let weight = 0;

  // Dagen i ugen: lørdag/søndag dyrere
  const dayOfWeek = new Date(date + "T00:00:00Z").getDay();
  if (dayOfWeek === 5) weight += 0.15; // fredag
  if (dayOfWeek === 6) weight += 0.3;  // lørdag
  if (dayOfWeek === 0) weight += 0.2;  // søndag
  if (dayOfWeek === 1) weight += -0.1; // mandag (billigere)
  if (dayOfWeek === 2) weight += -0.15; // tirsdag (billigst)
  if (dayOfWeek === 3) weight += -0.1; // onsdag

  // Helligdage og ferier
  for (const period of allPeriods) {
    if (date >= period.start && date <= period.end) {
      weight += period.weight;
    }
  }

  // Clampe til 0-1
  return Math.max(0, Math.min(1, weight));
}

/**
 * Find de billigste datoer i et fleksibelt vindue.
 * Returnerer top-N datoparer sorteret med billigst først.
 */
export function findBestDates(
  centerDepart: string,
  centerReturn: string,
  flexDays: number,
  topN: number,
  destinationId?: string
): Array<{
  depart: string;
  return: string;
  priceWeight: number;
  label: string;
  reasons: string[];
}> {
  const depart = new Date(centerDepart + "T00:00:00Z");
  const ret = new Date(centerReturn + "T00:00:00Z");
  const durationMs = ret.getTime() - depart.getTime();
  const durationDays = Math.round(durationMs / 86400000);

  const results: Array<{
    depart: string;
    return: string;
    priceWeight: number;
    label: string;
    reasons: string[];
  }> = [];

  for (let offset = -flexDays; offset <= flexDays; offset++) {
    const newDepart = new Date(depart.getTime() + offset * 86400000);
    const newReturn = new Date(newDepart.getTime() + durationMs);
    const depStr = newDepart.toISOString().slice(0, 10);
    const retStr = newReturn.toISOString().slice(0, 10);

    const depWeight = datePriceWeight(depStr, destinationId);
    const retWeight = datePriceWeight(retStr, destinationId);
    const pairWeight = (depWeight + retWeight) / 2;

    // Saml grunde
    const reasons: string[] = [];
    const dow = newDepart.getUTCDay();
    const dowNames = ["søn", "man", "tir", "ons", "tor", "fre", "lør"];
    if (dow === 2) reasons.push("Tirsdag = billigst at flyve");
    else if (dow === 3) reasons.push("Onsdag = billigere");
    else if (dow === 1) reasons.push("Mandag = billigere");

    for (const period of getAllPeriods(destinationId)) {
      if (depStr >= period.start && depStr <= period.end) {
        reasons.push(`Ligger i: ${period.label}`);
        break;
      }
    }

    results.push({
      depart: depStr,
      return: retStr,
      priceWeight: pairWeight,
      label: `${dowNames[dow]} ${newDepart.getUTCDate()} ${newDepart.toLocaleDateString("da-DK", { month: "short" })} → ${newReturn.getUTCDate()} ${newReturn.toLocaleDateString("da-DK", { month: "short" })}`,
      reasons,
    });
  }

  return results
    .sort((a, b) => a.priceWeight - b.priceWeight)
    .slice(0, topN);
}
