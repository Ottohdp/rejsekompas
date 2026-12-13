import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import HotelCatalog from "./HotelCatalog";
import { defaultFormValues as defaults } from "./defaults";

afterEach(() => vi.unstubAllGlobals());

it("runs only on click, uses the selected city and clears results on filter change", async () => {
  const fetchPage = vi.fn(async () => Response.json({ source: "https://book.octorate.com/", fetchedAt: new Date().toISOString(),
    rate: { label: "Double Room", amountEUR: 571.80, taxEUR: null, nights: 7 } }));
  vi.stubGlobal("fetch", fetchPage);
  render(<HotelCatalog values={{ ...defaults, destinationQuery: "Milan" }} />);
  fireEvent.click(screen.getByText(/Sammenlign hotelpriser/));
  expect(fetchPage).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /Hent priser fra 6 steder/ }));
  expect(await screen.findByText(/571,8/)).toBeTruthy();
  expect(fetchPage).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: /Stop/ }));
  fireEvent.change(screen.getByLabelText("Hotelområde"), { target: { value: "Rom" } });
  expect(screen.queryByText(/571,8/)).toBeNull();
});

it("stops the queue on a source pause and never converts errors into price rows", async () => {
  const fetchPage = vi.fn(async () => new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", fetchPage);
  render(<HotelCatalog values={{ ...defaults, destinationQuery: "Rom" }} />);
  fireEvent.click(screen.getByText(/Sammenlign hotelpriser/));
  fireEvent.click(screen.getByRole("button", { name: /Hent priser fra/ }));
  await waitFor(() => expect(screen.getByText(/sat på pause/)).toBeTruthy());
  expect(fetchPage).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/EUR/)).toBeNull();
});

it("offers all registered properties without a request and stops when the panel closes", async () => {
  const fetchPage = vi.fn(async () => Response.json({ rate: null }));
  vi.stubGlobal("fetch", fetchPage);
  render(<HotelCatalog values={defaults} />);
  const toggle = screen.getByText(/Sammenlign hotelpriser/);
  fireEvent.click(toggle);
  fireEvent.change(screen.getByLabelText("Hotelområde"), { target: { value: "*" } });
  expect(fetchPage).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /Hent priser fra/ }));
  await screen.findByText(/1 uden sikkert match/);
  fireEvent.click(toggle);
  expect(await screen.findByText(/Stoppet/)).toBeTruthy();
  expect(fetchPage).toHaveBeenCalledTimes(1);
});
