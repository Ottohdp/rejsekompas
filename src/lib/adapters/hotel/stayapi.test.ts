import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { StayApiAdapter } from "./stayapi";

const configMock = vi.hoisted(() => ({ env: { stayApiKey: "fixture" as string | undefined } }));
vi.mock("@/lib/config", () => ({ env: configMock.env }));
const dates = { checkInDate: "2027-02-10", checkOutDate: "2027-02-17" };
beforeEach(() => { configMock.env.stayApiKey = "fixture"; });
afterEach(() => vi.unstubAllGlobals());

it("returns no-key and makes no network request when the key is missing", async () => {
  configMock.env.stayApiKey = undefined;
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  expect(await new StayApiAdapter().searchHotels({ destinationId: "1234", ...dates })).toMatchObject({ items: [], error: "no key", usedMock: false });
  expect(fetchMock).not.toHaveBeenCalled();
});

it.each([null, "", "X", "1234", "lisbon", "LIS"])("does not treat destination %s as a verified hotel ID", async (destinationId) => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  const result = await new StayApiAdapter().searchHotels({ destinationId, ...dates });
  expect(result).toMatchObject({ items: [], usedMock: false, adapter: "stayapi" });
  expect(result.error).toContain("requires a mapped hotel ID");
  expect(fetchMock).not.toHaveBeenCalled();
});
