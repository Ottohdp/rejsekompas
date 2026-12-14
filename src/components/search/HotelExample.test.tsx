import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import SearchForm from "./SearchForm";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("displays a separate hotel quote on demand and drops it when the group changes", async () => {
  vi.stubEnv("NODE_ENV", "development");
  const submit = vi.fn();
  const fetchHotel = vi.fn(async (_url: string, init: RequestInit) => {
    const { returnDate } = JSON.parse(String(init.body));
    return Response.json({
      stay: { amountEUR: 1324, taxEUR: 84, nights: returnDate === "2027-02-17" ? 7 : 8 },
      fetchedAt: new Date().toISOString(),
      source: `https://book.octorate.com/octobook/site/reservation/result.xhtml?lang=en&codice=787593&checkin=2027-02-10&checkout=${returnDate}&pax=3&children=0`,
    });
  });
  vi.stubGlobal("fetch", fetchHotel);
  render(<SearchForm initial={{ destinationQuery: "Lissabon", rooms: 2, travelersAdults: 3 }} onSubmit={submit} />);
  expect(fetchHotel).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /hent hotelpris/i }));
  expect(await screen.findByText(/1.324 EUR/)).toBeTruthy();
  expect(screen.getByText(/84 EUR/)).toBeTruthy();
  expect(submit).not.toHaveBeenCalled();
  // Keep the hotel eligible, so conditional hiding cannot mask a stale price.
  fireEvent.change(document.getElementById("return")!, { target: { value: "2027-02-18" } });
  expect(screen.queryByText(/1.324 EUR/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /hent hotelpris/i }));
  expect(await screen.findByText(/1.324 EUR/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Antal voksne"), { target: { value: "4" } });
  expect(screen.queryByText(/1.324 EUR/)).toBeNull();
  expect(screen.getByRole("button", { name: /hent hotelpris/i })).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Antal voksne"), { target: { value: "2" } });
  expect(screen.queryByText(/1.324 EUR/)).toBeNull();
  expect(screen.queryByRole("button", { name: /hent hotelpris/i })).toBeNull();
});
