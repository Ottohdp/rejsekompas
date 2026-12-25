import type { TripProposal } from "@/lib/types";

export const SAVED_KEY = "rejsekompas.saved.v1";
export const MAX_SAVED = 30;

export type SavedGroup = { adults: number; rooms: number };

export type SavedProposal = {
  key: string;
  destination: string;
  hotel: string;
  departure: string;
  returnDate: string;
  total: number;
  demo: boolean;
  savedAt: number;
  group?: SavedGroup;
};

const safeString = (value: unknown, length = 200): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= length;
const date = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};
function validGroup(value: unknown): value is SavedGroup {
  if (!value || typeof value !== "object") return false;
  const g = value as Record<string, unknown>;
  return typeof g.adults === "number" && Number.isInteger(g.adults) && g.adults >= 1 && g.adults <= 9
    && typeof g.rooms === "number" && Number.isInteger(g.rooms) && g.rooms >= 1 && g.rooms <= 9;
}
function validate(value: unknown): SavedProposal | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (!safeString(item.key, 1024) || !safeString(item.destination) || !safeString(item.hotel)
    || !date(item.departure) || !date(item.returnDate) || item.departure > item.returnDate
    || typeof item.total !== "number" || !Number.isFinite(item.total) || item.total <= 0
    || (item.group !== undefined && !validGroup(item.group))
    || typeof item.demo !== "boolean" || typeof item.savedAt !== "number"
    || !Number.isFinite(item.savedAt) || item.savedAt < 0 || item.savedAt > 8.64e15) return null;
  return { key: item.key, destination: item.destination, hotel: item.hotel, departure: item.departure,
    returnDate: item.returnDate, total: item.total, demo: item.demo, savedAt: item.savedAt, ...(validGroup(item.group) ? { group: { adults: item.group.adults, rooms: item.group.rooms } } : {}) };
}

const isDemo = (p: TripProposal) => p.isDemo !== false || p.priceStatus !== "indicative" || !p.flight.quote || !p.hotel.quote;

export function proposalKey(p: TripProposal, group?: SavedGroup) {
  return JSON.stringify([isDemo(p), p.destinationId, p.hotel?.id, p.hotel?.name, p.flight?.id, p.flight?.departDate, p.flight?.returnDepartDate, group?.adults ?? null, group?.rooms ?? null]);
}

export function toSaved(p: TripProposal, now = Date.now(), group?: SavedGroup): SavedProposal | null {
  return validate({ key: proposalKey(p, group), destination: p.destinationLabel, hotel: p.hotel?.name,
    departure: p.flight?.departDate, returnDate: p.flight?.returnDepartDate,
    total: p.totalBasisDKK, demo: isDemo(p), savedAt: now, group });
}

export function parseSaved(text: string | null): SavedProposal[] {
  if (!text || text.length > 100_000) return [];
  try {
    const raw: unknown = JSON.parse(text);
    if (!Array.isArray(raw)) return [];
    const result: SavedProposal[] = [];
    const seen = new Set<string>();
    for (const value of raw) {
      const item = validate(value);
      if (item && !seen.has(item.key)) { result.push(item); seen.add(item.key); }
      if (result.length >= MAX_SAVED) break;
    }
    return result;
  } catch { return []; }
}
