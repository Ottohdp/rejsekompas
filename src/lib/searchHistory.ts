// Prishistorik per søgning — gemmer søgninger til disk så brugeren kan se
// hvordan priserne har udviklet sig over tid for samme destination.
//
// Data gemmes i src/data/searchHistory.json og overlever server-genstart.
// Hver post indeholder destination, datoer, totalpris og tidspunkt.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const HISTORY_FILE = join(process.cwd(), "src", "data", "searchHistory.json");
const MAX_ENTRIES = 200; // Hold filen rimelig lille

export type SearchHistoryEntry = {
  id: string;
  destinationId: string;
  destinationLabel: string;
  departureDate: string;
  returnDate: string;
  totalBasisDKK: number;
  flightBasisDKKTotal: number;
  hotelBasisDKKTotal: number;
  fetchedAt: number; // unix timestamp ms
};

type HistoryStore = {
  updatedAt: string;
  entries: SearchHistoryEntry[];
};

function ensureHistoryDir(): void {
  const dir = join(HISTORY_FILE, "..");
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

function loadStore(): HistoryStore {
  if (!existsSync(HISTORY_FILE)) {
    return { updatedAt: new Date().toISOString(), entries: [] };
  }
  try {
    const raw = readFileSync(HISTORY_FILE, "utf8");
    const data = JSON.parse(raw) as HistoryStore;
    return data;
  } catch {
    return { updatedAt: new Date().toISOString(), entries: [] };
  }
}

function saveStore(store: HistoryStore): void {
  ensureHistoryDir();
  store.updatedAt = new Date().toISOString();
  writeFileSync(HISTORY_FILE, JSON.stringify(store, null, 2), "utf8");
}

let dirty = false;
let flushTimer: NodeJS.Timeout | null = null;

/** Tilføj en søgning til historikken (debounced disk-write). */
export function addSearchHistory(entry: Omit<SearchHistoryEntry, "id">): void {
  const store = loadStore();
  const newEntry: SearchHistoryEntry = {
    ...entry,
    id: `${entry.destinationId}-${entry.departureDate}-${entry.fetchedAt}`,
  };
  store.entries.unshift(newEntry);
  store.entries = store.entries.slice(0, MAX_ENTRIES);
  saveStore(store);
}

/** Hent historik for en destination, sorteret med nyeste først. */
export function getSearchHistory(
  destinationId: string
): SearchHistoryEntry[] {
  const store = loadStore();
  return store.entries
    .filter((e) => e.destinationId === destinationId)
    .sort((a, b) => b.fetchedAt - a.fetchedAt);
}

/** Hent alle historik-poster, sorteret med nyeste først. */
export function getAllSearchHistory(): SearchHistoryEntry[] {
  const store = loadStore();
  return [...store.entries].sort((a, b) => b.fetchedAt - a.fetchedAt);
}

/** Beregn prisændring mellem første og sidste post for en destination. */
export function getPriceTrend(
  destinationId: string
): {
  firstPrice: number | null;
  lastPrice: number | null;
  change: number | null; // positiv = steget, negativ = faldet, null = utilstrækkelig data
  entries: SearchHistoryEntry[];
} {
  const entries = getSearchHistory(destinationId);
  if (entries.length === 0) {
    return { firstPrice: null, lastPrice: null, change: null, entries: [] };
  }
  const sorted = [...entries].sort((a, b) => a.fetchedAt - b.fetchedAt);
  const firstPrice = sorted[0].totalBasisDKK;
  const lastPrice = sorted[sorted.length - 1].totalBasisDKK;
  const change = lastPrice - firstPrice;
  return { firstPrice, lastPrice, change, entries };
}
