import { afterEach, expect, it, vi } from "vitest";
import { AviationStackAdapter } from "./aviationstack";

vi.mock("@/lib/config", () => ({ env: { aviationStackKey: "test-fixture" } }));
afterEach(() => vi.unstubAllGlobals());

it("sends the key only over HTTPS without following redirects", async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 403 }));
  vi.stubGlobal("fetch", fetchMock);

  const result = await new AviationStackAdapter().searchFlights({
    fromAirportCode: "CPH", departDate: "2027-02-10", returnDate: "2027-02-17",
  });

  expect(fetchMock).toHaveBeenCalledOnce();
  const [request, options] = fetchMock.mock.calls[0];
  expect(new URL(request).origin).toBe("https://api.aviationstack.com");
  expect(options.redirect).toBe("error");
  expect(result.items).toEqual([]);
  expect(result.error).toBe("AviationStack HTTP 403");
});
