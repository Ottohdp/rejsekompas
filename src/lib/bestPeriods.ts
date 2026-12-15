// "Billigste periode"-finder for fleksible rejsedatoer.
//
// I stedet for en live priskurve (som kræver API-kvoter/bot-sårbar scraping)
// scorer vi hver kandidat-dato i et fleksibelt vindue ud fra deterministiske
// faktorer vi kan stole på:
//   - Ugensdag (fly er typisk billigst tir–tors, dyrere fre/søn)
//   - Danske helligdage & bro-ferier (stor prisspids)
//   - Danske skoleferier (familie-peak)
//   - Månedens efterspørgsel for destinationen (sæsonprofil)
//   - Historiske observerede priser (hvis tilgængelige)
//
// Resultatet er en rangeret liste over de billigste perioder, hver med en
// forklaring og et vejr-kvalitetstal, så brugeren kan vurdere trade-off.
//
// Alt er deterministisk og testbart — ingen netværk, ingen tilfældighed.

import {
  SEASONS,
  type SeasonProfile,
} from "@/lib/scoring";
import {
  isDanishHoliday,
  vacationForDate,
  vacationOverlapDays,
  addDaysIso,
  weekdayOf,
} from "@/lib/danishCalendar";

export type ObservedPrice = {
  departureDate: string;
  totalBasisDKK: number;
  fetchedAt: number;
};

export type BestPeriodInput = {
  destinationId: string;
  baseDepartureDate: string; // YYYY-MM-DD
  baseReturnDate: string; // YYYY-MM-DD
  flexDays: number; // ±vindue
  observed?: ObservedPrice[]; // valgfri historisk prisdato
};

export type BestPeriodFactors = {
  holiday: number; // 0-1
  vacation: number; // 0-1
  weekday: number; // 0-1
  monthDemand: number; // 0-1
  historical: number | null; // 0-1 eller null hvis ingen data
};

export type BestPeriod = {
  departureDate: string;
  returnDate: string;
  nights: number;
  costIndex: number; // 0-1, lavere = forventes billigere
  factors: BestPeriodFactors;
  weatherQuality: number; // 0-1 (1 = optimal vejr for destination)
  inBadSeason: boolean;
  reasons: string[];
};

const diffDays = (a: string, b: string): number =>
  Math.round(
    (new Date(b + "T00:00:00Z").getTime() -
      new Date(a + "T00:00:00Z").getTime()) /
      86_400_000
  );

// Flypriser er empirisk lavest tir–tors og højest fredag/søndag.
// Returnerer 0-1 (0 = billigst).
function weekdayCost(departIso: string): number {
  const wd = weekdayOf(departIso); // 0=søn..6=lør
  const table = [0.5, 0.35, 0.1, 0.1, 0.1, 0.65, 0.35]; // søn lør man tir ons tors fre
  return table[wd] ?? 0.4;
}

// Helligdag/bro: 1 hvis afrejse eller retur ER helligdag, 0.5 hvis inden for
// 2 dage, ellers 0.
function holidayCost(departIso: string, returnIso: string): number {
  let score = 0;
  for (const d of [departIso, returnIso]) {
    if (isDanishHoliday(d)) {
      score = Math.max(score, 1);
    } else if (
      isDanishHoliday(addDaysIso(d, 1)) ||
      isDanishHoliday(addDaysIso(d, -1)) ||
      isDanishHoliday(addDaysIso(d, 2))
    ) {
      score = Math.max(score, 0.5);
    }
  }
  return score;
}

// Andel af opholdets dage der falder i en dansk skoleferie.
function vacationCost(departIso: string, returnIso: string): number {
  const nights = Math.max(1, diffDays(departIso, returnIso));
  let overlap = 0;
  let d = departIso;
  while (d <= returnIso) {
    const v = vacationForDate(d);
    if (v) overlap = Math.max(overlap, vacationOverlapDays(departIso, returnIso, v));
    d = addDaysIso(d, 1);
    if (nights > 45) break; // sikkerhedsstop
  }
  return Math.min(1, overlap / nights);
}

// Månedens efterspørgsel: høj kvalitetssæson = peak = dyrere.
function monthDemandCost(departIso: string, dest: SeasonProfile | undefined): number {
  if (!dest) return 0.4;
  const m = Number(departIso.slice(5, 7));
  if (dest.goodMonths.includes(m)) return 0.9;
  if (dest.shoulderMonths.includes(m)) return 0.5;
  if (dest.badMonths.includes(m)) return 0.15;
  return 0.4;
}

// Vejr-kvalitet over opholdet (0-1). Genbruger samme logik som scoring.ts.
export function seasonQualityOver(departIso: string, returnIso: string, dest: SeasonProfile | undefined): number {
  if (!dest) return 0.5;
  let good = 0, shoulder = 0, bad = 0, total = 0;
  let d = departIso;
  while (d <= returnIso) {
    const m = Number(d.slice(5, 7));
    total++;
    if (dest.goodMonths.includes(m)) good++;
    else if (dest.shoulderMonths.includes(m)) shoulder++;
    else bad++;
    d = addDaysIso(d, 1);
    if (total > 60) break;
  }
  if (total === 0) return 0.5;
  return (good * 1.0 + shoulder * 0.5 + bad * 0.2) / total;
}

// Historisk pris-signal: normaliser kandidatens måned mod det observerede
// gennemsnit. Lavere observeret pris i måned → lavere signal (billigere).
function historicalCost(
  departIso: string,
  observed: ObservedPrice[] | undefined
): number | null {
  if (!observed || observed.length === 0) return null;
  const candidateMonth = departIso.slice(0, 7);
  const inMonth = observed.filter((o) => o.departureDate.slice(0, 7) === candidateMonth);
  const prices = inMonth.length ? inMonth : observed;
  if (prices.length === 0) return null;
  const avg = prices.reduce((s, o) => s + o.totalBasisDKK, 0) / prices.length;
  const globalAvg = observed.reduce((s, o) => s + o.totalBasisDKK, 0) / observed.length;
  if (globalAvg <= 0) return 0.5;
  // Under gennemsnit → billigere (lavere kost) ; over → dyrere.
  const ratio = avg / globalAvg;
  return Math.min(1, Math.max(0, (ratio - 0.85) / 0.3)); // 0.85x=0, 1.15x=1
}

// Vægte (sum = 1). Uden historisk data redistribueres historik-vægten.
const W = { holiday: 0.3, vacation: 0.25, weekday: 0.2, monthDemand: 0.15, historical: 0.1 };

export function findBestPeriods(
  input: BestPeriodInput,
  maxResults = 5
): BestPeriod[] {
  const { destinationId, baseDepartureDate, baseReturnDate, flexDays, observed } = input;
  const profile = SEASONS[destinationId];
  const nights = Math.max(1, diffDays(baseDepartureDate, baseReturnDate));
  const maxFlex = Math.max(0, Math.floor(flexDays));

  // Vægte omfordelt hvis ingen historik.
  const hasHist = !!observed && observed.length > 0;
  const scale = hasHist ? 1 : 1 / (1 - W.historical);
  const wHoliday = W.holiday * scale;
  const wVacation = W.vacation * scale;
  const wWeekday = W.weekday * scale;
  const wMonth = W.monthDemand * scale;
  const wHist = hasHist ? W.historical : 0;

  const results: BestPeriod[] = [];
  for (let offset = -maxFlex; offset <= maxFlex; offset++) {
    const depart = addDaysIso(baseDepartureDate, offset);
    const ret = addDaysIso(depart, nights); // bevar opholdets længde
    const f = {
      holiday: holidayCost(depart, ret),
      vacation: vacationCost(depart, ret),
      weekday: weekdayCost(depart),
      monthDemand: monthDemandCost(depart, profile),
      historical: historicalCost(depart, observed),
    };

    const histTerm = f.historical !== null ? f.historical * wHist : 0;
    const costIndex =
      f.holiday * wHoliday +
      f.vacation * wVacation +
      f.weekday * wWeekday +
      f.monthDemand * wMonth +
      histTerm;

    const wq = seasonQualityOver(depart, ret, profile);
    const inBadSeason = profile ? profile.badMonths.includes(Number(depart.slice(5, 7))) : false;

    const reasons: string[] = [];
    if (f.holiday >= 1) reasons.push("Falder på dansk helligdag/ferie (dyrt).");
    else if (f.holiday >= 0.5) reasons.push("Lige ved en helligdag/bridge-ferie.");
    else reasons.push("Ingen helligdage i perioden.");
    if (f.vacation >= 0.5) reasons.push("Overlapper dansk skoleferie (familie-peak).");
    else if (f.vacation > 0) reasons.push("Delvist i skoleferie.");
    else reasons.push("Uden for skoleferier.");
    if (f.weekday <= 0.15) reasons.push("Afrejser tir–tors (typisk billigst).");
    else if (f.weekday >= 0.6) reasons.push("Afrejser fredag (typisk dyrest).");
    else if (f.weekday >= 0.45) reasons.push("Afrejser weekend (oftere dyrere).");
    if (f.monthDemand >= 0.8) reasons.push("Peak-sæson for destinationen.");
    else if (f.monthDemand <= 0.2) reasons.push("Lav sæson (billigere, mere regn).");
    if (inBadSeason) reasons.push("Bemærk: regntid for destinationen.");

    results.push({
      departureDate: depart,
      returnDate: ret,
      nights,
      costIndex: Math.round(costIndex * 1000) / 1000,
      factors: f,
      weatherQuality: Math.round(wq * 100) / 100,
      inBadSeason,
      reasons,
    });
  }

  // Rangér: billigst først, men hold værdien (vejr) som sekundær sortering
  // så to lige billige perioder rangeres med bedst vejr først.
  results.sort((a, b) =>
    a.costIndex - b.costIndex || b.weatherQuality - a.weatherQuality
  );

  return results.slice(0, maxResults);
}
