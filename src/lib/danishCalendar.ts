// Dansk kalender: helligdage og skoleferier 2026–2027.
//
// Bruges af bestPeriods.ts til at identificere peak-rejsetider (dyre perioder)
// så vi kan anbefale de billigste fleksible perioder. Datoer er verificeret
// mod flere kommune-kalendere og helligdage-dk.dk (2026-12-14).

export type DateRange = {
  name: string;
  start: string; // YYYY-MM-DD (inkl.)
  end: string; // YYYY-MM-DD (inkl.)
};

// Officielle helligdage + traditionelle rejse-toppe.
export const DANISH_HOLIDAYS_2026: string[] = [
  "2026-01-01", // Nytårsdag
  "2026-04-02", // Skærtorsdag
  "2026-04-03", // Langfredag
  "2026-04-05", // Påskedag
  "2026-04-06", // 2. påskedag
  "2026-05-14", // Kristi Himmelfart
  "2026-05-24", // Pinsedag
  "2026-05-25", // 2. pinsedag
  "2026-12-24", // Juleaften (rejse-top)
  "2026-12-25", // Juledag
  "2026-12-26", // 2. juledag
  "2026-12-31", // Nytårsaften (rejse-top)
];

export const DANISH_HOLIDAYS_2027: string[] = [
  "2027-01-01", // Nytårsdag
  "2027-03-25", // Skærtorsdag
  "2027-03-26", // Langfredag
  "2027-03-28", // Påskedag
  "2027-03-29", // 2. påskedag
  "2027-05-06", // Kristi Himmelfart
  "2027-05-16", // Pinsedag
  "2027-05-17", // 2. pinsedag
  "2027-05-05", // Grundlovsdag
  "2027-12-24", // Juleaften
  "2027-12-25", // Juledag
  "2027-12-26", // 2. juledag
  "2027-12-31", // Nytårsaften
];

// Skoleferier = peak for familierese = høj efterspørgsel = dyrere.
export const DANISH_SCHOOL_VACATIONS: DateRange[] = [
  { name: "Efterårsferie 2026", start: "2026-10-10", end: "2026-10-18" },
  { name: "Juleferie 2026/27", start: "2026-12-19", end: "2027-01-04" },
  { name: "Vinterferie 2027", start: "2027-02-13", end: "2027-02-21" },
  { name: "Påskeferie 2027", start: "2027-03-20", end: "2027-03-29" },
  { name: "Kr. Himmelfartsferie 2027", start: "2027-05-06", end: "2027-05-09" },
  { name: "Pinseferie 2027", start: "2027-05-15", end: "2027-05-17" },
  { name: "Sommerferie 2027", start: "2027-06-26", end: "2027-08-08" },
];

const ALL_HOLIDAYS = new Set([...DANISH_HOLIDAYS_2026, ...DANISH_HOLIDAYS_2027]);

/** Er datoen (YYYY-MM-DD) en dansk helligdag eller rejse-top? */
export function isDanishHoliday(dateIso: string): boolean {
  return ALL_HOLIDAYS.has(dateIso);
}

/** Hvilken skoleferie (hvis nogen) dækker datoen? */
export function vacationForDate(dateIso: string): DateRange | null {
  for (const v of DANISH_SCHOOL_VACATIONS) {
    if (dateIso >= v.start && dateIso <= v.end) return v;
  }
  return null;
}

/** Tæller hvor mange nætter i et ophold (start..slut) falder på en ferie. */
export function vacationOverlapDays(
  startIso: string,
  endIso: string,
  vacation: DateRange
): number {
  // Antaf start < end og at alle datoer er gyldige.
  let count = 0;
  let d = startIso;
  while (d <= endIso) {
    if (d >= vacation.start && d <= vacation.end) count++;
    d = addDaysIso(d, 1);
  }
  return count;
}

/** Tilføjer N dage til en ISO-dato (YYYY-MM-DD) → ISO. */
export function addDaysIso(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Ugens dag for en ISO-dato: 0=søn .. 6=lør (UTC). */
export function weekdayOf(iso: string): number {
  return new Date(iso + "T00:00:00Z").getUTCDay();
}
