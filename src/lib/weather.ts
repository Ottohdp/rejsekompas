// Vejrdata via WeatherAPI.com (med API-nøgle) eller Open-Meteo (fallback).
//
// WeatherAPI.com har en gratis tier på 1.000.000 kald/måned og kræver en API-nøgle.
// Hvis WEATHERAPI_API_KEY ikke er sat, falder vi tilbage til Open-Meteo (gratis, ingen nøgle).
//
// Alle kald er server-side og caches i hukommelsen i 30 minutter, så vi ikke
// rammer API'et unødigt gentagne gange for samme destination + periode.

import { Destination } from "@/lib/types";

type WeatherApiDay = {
  maxtemp_c: number;
  mintemp_c: number;
  totalprecip_mm: number;
  condition: { code: number; text: string; icon: string };
};

type WeatherApiForecastDay = {
  date: string;
  day: WeatherApiDay;
};

type WeatherApiForecast = {
  forecastday: WeatherApiForecastDay[];
};

type WeatherApiResponse = {
  forecast: WeatherApiForecast;
};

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
  weathercode: number; // Vejrkode (WMO for Open-Meteo, WeatherAPI-kode for WeatherAPI)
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

function getWeatherApiKey(): string | undefined {
  // Dette modul kører kun server-side, så vi kan læse process.env direkte.
  return process.env.WEATHERAPI_API_KEY;
}

function daysBetween(startDate: string, endDate: string): number {
  return (
    Math.ceil(
      (new Date(endDate).getTime() - new Date(startDate).getTime()) /
        (1000 * 60 * 60 * 24)
    ) + 1
  );
}

// Accept only one ordered observation for every requested calendar date.
function coversDates(dates: string[], start: string, end: string): boolean {
  const count = daysBetween(start, end);
  if (!Number.isInteger(count) || count < 1 || dates.length !== count) return false;
  const first = new Date(start + "T00:00:00Z");
  if (!Number.isFinite(first.getTime())) return false;
  return dates[0] === start && dates[dates.length - 1] === end &&
    dates.every((date, index) => {
      const expected = new Date(first.getTime() + index * 86400000);
      return date === expected.toISOString().slice(0, 10);
    });
}

async function fetchWeatherApi(
  lat: number,
  lon: number,
  startDate: string,
  endDate: string
): Promise<WeatherResult | null> {
  const apiKey = getWeatherApiKey();
  if (!apiKey) return null;

  try {
    const days = daysBetween(startDate, endDate);
    const url =
      `https://api.weatherapi.com/v1/forecast.json?` +
      `key=${encodeURIComponent(apiKey)}&` +
      `q=${lat.toFixed(4)},${lon.toFixed(4)}&` +
      `days=${days}&aqi=no&alerts=no`;

    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;

    const json = (await res.json()) as WeatherApiResponse;
    const forecastDays = json.forecast.forecastday?.filter(day => day.date >= startDate && day.date <= endDate);
    // Forecasts may begin today rather than on the requested trip date.
    if (!forecastDays || !coversDates(forecastDays.map(day => day.date), startDate, endDate)) return null;

    const result: WeatherResult = {
      temperatureMax: Math.max(...forecastDays.map((d) => d.day.maxtemp_c)),
      temperatureMin: Math.min(...forecastDays.map((d) => d.day.mintemp_c)),
      precipitationSum: forecastDays.reduce(
        (a, b) => a + b.day.totalprecip_mm,
        0
      ),
      weathercode: mostFrequent(
        forecastDays.map((d) => d.day.condition.code)
      ),
      days: forecastDays.length,
    };
    return result;
  } catch {
    return null;
  }
}

async function fetchOpenMeteo(
  lat: number,
  lon: number,
  startDate: string,
  endDate: string
): Promise<WeatherResult> {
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
  if (!daily || !Array.isArray(daily.time) || !coversDates(daily.time, startDate, endDate) ||
      ![daily.temperature_2m_max, daily.temperature_2m_min, daily.precipitation_sum, daily.weathercode].every(values =>
        Array.isArray(values) && values.length === daily.time.length && values.every(Number.isFinite))) {
    throw new Error("Open-Meteo forecast does not cover the requested dates");
  }

  return {
    temperatureMax: Math.max(...daily.temperature_2m_max),
    temperatureMin: Math.min(...daily.temperature_2m_min),
    precipitationSum: daily.precipitation_sum.reduce((a, b) => a + b, 0),
    weathercode: mostFrequent(daily.weathercode),
    days: daily.time.length,
  };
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

  // Prøv WeatherAPI først (når nøgle er konfigureret)
  const weatherApiResult = await fetchWeatherApi(
    lat,
    lon,
    startDate,
    endDate
  );
  if (weatherApiResult) {
    setCached(key, weatherApiResult);
    return weatherApiResult;
  }

  // Fallback til Open-Meteo
  const result = await fetchOpenMeteo(lat, lon, startDate, endDate);
  setCached(key, result);
  return result;
}

// Vejrkoder → dansk beskrivelse + emoji
// Støtter både WMO-koder (Open-Meteo, 0-99) og WeatherAPI-koder (1000+)
export function weatherLabel(code: number): string {
  // WMO-koder (Open-Meteo)
  switch (code) {
    case 0:
      return "Klart vejr ☀️";
    case 1:
      return "Meget klar Himmel 🌤️";
    case 2:
      return "Let skyet ⛅";
    case 3:
      return "Skyet ☁️";
    case 45:
      return "Tåge 🌫️";
    case 48:
      return "Tåge med rim 🌫️";
    case 51:
      return "Let drypvis regn 🌦️";
    case 53:
      return "Drypvis regn 🌦️";
    case 55:
      return "Kraftig drypvis regn 🌧️";
    case 56:
      return "Let frossen regn 🌧️";
    case 57:
      return "Kraftig frossen regn 🌧️";
    case 61:
      return "Let regn 🌧️";
    case 63:
      return "Moderat regn 🌧️";
    case 65:
      return "Kraftig regn 🌧️";
    case 66:
      return "Let frossen regn 🌧️";
    case 67:
      return "Kraftig frossen regn 🌧️";
    case 71:
      return "Let sne ❄️";
    case 73:
      return "Moderat sne ❄️";
    case 75:
      return "Kraftig sne ❄️";
    case 77:
      return "Snegryn ❄️";
    case 80:
      return "Let regnbyge 🌦️";
    case 81:
      return "Regnbyge 🌦️";
    case 82:
      return "Kraftig regnbyge 🌦️";
    case 85:
      return "Let snebyge ❄️";
    case 86:
      return "Kraftig snebyge ❄️";
    case 95:
      return "Tordenvejr ⛈️";
    case 96:
      return "Tordenvejr med let hagl ⛈️";
    case 99:
      return "Tordenvejr med kraftig hagl ⛈️";
  }

  // WeatherAPI-koder (1000+)
  switch (code) {
    case 1000:
      return "Klart vejr ☀️";
    case 1003:
      return "Delvist skyet ⛅";
    case 1006:
      return "Skyet ☁️";
    case 1009:
      return "Overskyet ☁️";
    case 1030:
    case 1135:
      return "Tåge 🌫️";
    case 1147:
      return "Let frosttåge 🌫️";
    case 1063:
      return "Lokal regn mulig 🌦️";
    case 1150:
      return "Lokal let drypvis regn 🌦️";
    case 1153:
      return "Let drypvis regn 🌦️";
    case 1168:
      return "Frossen drypvis regn 🌧️";
    case 1171:
      return "Kraftig frossen drypvis regn 🌧️";
    case 1180:
      return "Let regn 🌧️";
    case 1183:
      return "Moderat regn 🌧️";
    case 1186:
      return "Kraftig regn 🌧️";
    case 1189:
    case 1240:
      return "Let regnbyge 🌦️";
    case 1192:
    case 1243:
      return "Moderat eller kraftig regnbyge 🌧️";
    case 1195:
    case 1246:
      return "Styrtregnbyge 🌧️";
    case 1198:
      return "Let sne ❄️";
    case 1201:
      return "Moderat sne ❄️";
    case 1204:
      return "Kraftig sne ❄️";
    case 1207:
    case 1255:
      return "Let snedrys ❄️";
    case 1210:
    case 1258:
      return "Moderat eller kraftig snedrys ❄️";
    case 1213:
    case 1273:
      return "Lokal let regn med torden ⛈️";
    case 1216:
    case 1276:
      return "Moderat eller kraftig regn med torden ⛈️";
    case 1219:
    case 1279:
      return "Lokal let sne med torden ⛈️";
    case 1222:
    case 1282:
      return "Moderat eller kraftig sne med torden ⛈️";
    case 1066:
      return "Lokal sne mulig ❄️";
    case 1069:
      return "Lokal slud mulig 🌨️";
    case 1072:
      return "Lokal frossen drypvis regn mulig 🌧️";
    case 1087:
      return "Tordenbyger mulige ⛈️";
    case 1114:
      return "Vejrende sne ❄️";
    case 1117:
      return "Snestorm ❄️";
    case 1237:
    case 1249:
    case 1252:
    case 1261:
    case 1264:
      return "Slud / isterninger 🌨️";
    default:
      return "Udefineret vejr";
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
