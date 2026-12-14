import { afterEach, expect, it, vi } from "vitest";
import { AviationStackAdapter } from "./aviationstack";

vi.mock("@/lib/config", () => ({ env: { aviationStackKey: "test-fixture" } }));
afterEach(() => vi.unstubAllGlobals());

it("does not send credentials or produce fares for a schedule-only source", async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  const result = await new AviationStackAdapter().searchFlights({
    fromAirportCode: "CPH", departDate: "2027-02-10", returnDate: "2027-02-17",
  });
  expect(fetchMock).not.toHaveBeenCalled();
  expect(result.items).toEqual([]);
  expect(result.error).toContain("round-trip fares");
});
