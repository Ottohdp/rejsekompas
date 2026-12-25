import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchWeather } from "./weather";

const d = (date: string, max = 24) => ({ date, day: { maxtemp_c: max, mintemp_c: 13, totalprecip_mm: 0, condition: {code:1000,text:"clear",icon:""} } });
const open = (dates: string[]) => ({ daily: {time:dates,temperature_2m_max:dates.map(()=>21),temperature_2m_min:dates.map(()=>12),precipitation_sum:dates.map(()=>1),weathercode:dates.map(()=>0)} });
const start = "2027-03-10", end = "2027-03-11";
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("weather observations match the requested trip dates", () => {
  it("uses only the complete requested WeatherAPI date window", async () => {
    vi.stubEnv("WEATHERAPI_API_KEY", "synthetic-fixture-key");
    const mock = vi.fn().mockResolvedValue(Response.json({forecast:{forecastday:[d("2027-03-09",90),d(start,24),d(end,25)]}}));
    vi.stubGlobal("fetch",mock);
    expect(await fetchWeather(1,1,start,end)).toMatchObject({temperatureMax:25,days:2});
    expect(mock).toHaveBeenCalledTimes(1);
  });
  it("falls back when WeatherAPI dates describe today, not the trip", async () => {
    vi.stubEnv("WEATHERAPI_API_KEY","synthetic-fixture-key");
    const mock = vi.fn().mockResolvedValueOnce(Response.json({forecast:{forecastday:[d("2027-03-01"),d("2027-03-02")]}})).mockResolvedValueOnce(Response.json(open([start,end])));
    vi.stubGlobal("fetch",mock);
    expect(await fetchWeather(2,2,start,end)).toMatchObject({temperatureMax:21,days:2});
    expect(mock).toHaveBeenCalledTimes(2);
  });
  it("never treats duplicate dates as complete coverage", async () => {
    vi.stubEnv("WEATHERAPI_API_KEY","synthetic-fixture-key");
    const mock = vi.fn().mockResolvedValueOnce(Response.json({forecast:{forecastday:[d(start),d(start)]}})).mockResolvedValueOnce(Response.json(open([start,end])));
    vi.stubGlobal("fetch",mock);
    expect(await fetchWeather(3,3,start,end)).toMatchObject({temperatureMax:21,days:2});
    expect(mock).toHaveBeenCalledTimes(2);
  });
  it("fails closed when the fallback also has the wrong date window", async () => {
    vi.stubEnv("WEATHERAPI_API_KEY","");
    vi.stubGlobal("fetch",vi.fn().mockResolvedValue(Response.json(open(["2027-03-09",start]))));
    await expect(fetchWeather(4,4,start,end)).rejects.toThrow("requested dates");
  });
  it("rejects incomplete parallel arrays instead of producing invalid figures", async () => {
    vi.stubEnv("WEATHERAPI_API_KEY","");
    const result = open([start,end]); result.daily.temperature_2m_max = [21];
    vi.stubGlobal("fetch",vi.fn().mockResolvedValue(Response.json(result)));
    await expect(fetchWeather(5,5,start,end)).rejects.toThrow("requested dates");
  });
});
