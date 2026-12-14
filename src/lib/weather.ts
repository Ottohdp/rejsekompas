// Vejrdata via Open-Meteo (gratis, ingen API-nøgle påkrævet).
//
// Open-Meteo tilbyder 7-dages forecast uden rate-limit for ikke-kommercial
// brug. Vi henter daglige maksimum/minimum-temperatur, nedbør og vejrkode
// for rejsens periode og sammenfatter det til ét objekt pr. destination.
//
// Alle kald er server-side og caches i hukommelsen i 30 minutter, så vi ikke
// rammer API'et unødigt gentagne gange for samme destination + periode.

import { Destination } from "@/lib/types";

type DailyWeather = {
  temperature_2m_max: number[];
  temperature_2m_min: number[];
  precipitation_sum: number[];
  weathercode: number[];
  time: string[];
};

type OpenMeteoResponse = {
  daily: DailyWeather;
};

type WeatherResult = {
  temperatureMax: number; // °C, varmeste dag i perioden
  temperatureMin: number; // °C, koldeste nat i perioden
  precipitationSum: number; // mm, samlet nedbør i perioden
  weathercode: number; // WMO-kode, mest hyppige
  days: number;
};

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutter

type CacheEntry = {
  data: WeatherResult;
  fetchedAt: number;
};

const cache = new Map<string, CacheEntry>();

function cacheKey(lat: number, lon: number, start: string, end: string): string {
  return `${lat.toFixed(4)},${lon.toFixed(4)}|${start}|${end}`;
}

function getCached(key: string): WeatherResult | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.fetchedAt > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

function setCached(key: string, data: WeatherResult): void {
  cache.set(key, { data, fetchedAt: Date.now() });
}

function mostFrequent(codes: number[]): number {
  const counts: Record<number, number> = {};
  for (const c of codes) {
    counts[c] = (counts[c] ?? 0) + 1;
  }
  let best = codes[0];
  let bestCount = 0;
  for (const c of Object.keys(counts).map(Number)) {
    if (counts[c] > bestCount) {
      best = c;
      bestCount = counts[c];
    }
  }
  return best;
}

export async function fetchWeather(
  lat: number,
  lon: number,
  startDate: string,
  endDate: string
): Promise<WeatherResult> {
  const key = cacheKey(lat, lon, startDate, endDate);
  const cached = getCached(key);
  if (cached) return cached;

  const url =
    `https://api.open-meteo.com/v1/forecast?` +
    `latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&` +
    `daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode&` +
    `timezone=auto&start_date=${encodeURIComponent(startDate)}&` +
    `end_date=${encodeURIComponent(endDate)}`;

  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const json = (await res.json()) as OpenMeteoResponse;
  const daily = json.daily;

  const result: WeatherResult = {
    temperatureMax: Math.max(...daily.temperature_2m_max),
    temperatureMin: Math.min(...daily.temperature_2m_min),
    precipitationSum: daily.precipitation_sum.reduce((a, b) => a + b, 0),
    weathercode: mostFrequent(daily.weathercode),
    days: daily.time.length,
  };

  setCached(key, result);
  return result;
}

// WMO weather codes → dansk beskrivelse + emoji
export function weatherLabel(code: number): string {
  switch (code) {
    case 0: return "Klart vejr ☀️";
    case 1: return "Meget klar Himmel 🌤️";
    case 2: return "Let skyet ⛅";
    case 3: return "Skyet ☁️";
    case 45: return "Tåke 🌫️";
    case 48: return "Tåke med rim 🌫️";
    case 51: return "Let drypvis regn 🌦️";
    case 53: return "Drypvis regn 🌦️";
    case 55: return "Kraftig drypvis regn 🌧️";
    case 56: return "Let frossen regn 🌧️";
    case 57: return "Kraftig frossen regn 🌧️";
    case 61: return "Let regn 🌧️";
    case 63: return "Moderat regn 🌧️";
    case 65: return "Kraftig regn 🌧️";
    case 66: return "Let frossen regn 🌧️";
    case 67: return "Kraftig frossen regn 🌧️";
    case 71: return "Let sne ❄️";
    case 73: return "Moderat sne ❄️";
    case 75: return "Kraftig sne ❄️";
    case 77: return "Snegryn ❄️";
    case 80: return "Let regnbyge 🌦️";
    case 81: return "Regnbyge 🌦️";
    case 82: return "Kraftig regnbyge 🌦️";
    case 85: return "Let snebyge ❄️";
    case 86: return "Kraftig snebyge ❄️";
    case 95: return "Tordenvejr ⛈️";
    case 96: return "Tordenvejr med let hagl ⛈️";
    case 99: return "Tordenvejr med kraftig hagl ⛈️";
    default: return "Udefineret vejr";
  }
}

export function weatherComfort(result: WeatherResult): "god" | "blandet" | "dårlig" {
  const avgTemp = (result.temperatureMax + result.temperatureMin) / 2;
  const rainPerDay = result.precipitationSum / Math.max(1, result.days);
  if (avgTemp >= 18 && avgTemp <= 30 && rainPerDay < 3) return "god";
  if (avgTemp >= 15 && avgTemp <= 35 && rainPerDay < 8) return "blandet";
  return "dårlig";
}

/**
 * Henter vejr for en destination i en given periode.
 * Returnerer null hvis destinationen mangler koordinater eller API'et fejler.
 */
export async function getDestinationWeather(
  dest: Destination | undefined,
  departDate: string,
  returnDate: string
): Promise<WeatherResult | null> {
  if (!dest) return null;
  try {
    return await fetchWeather(dest.lat, dest.lon, departDate, returnDate);
  } catch {
    return null;
  }
}
