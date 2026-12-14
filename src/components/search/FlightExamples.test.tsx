import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { defaultFormValues } from "./defaults";
import SearchForm from "./SearchForm";

it("keeps alternative dates separate and clears stale observations", async () => {
  vi.stubEnv("NODE_ENV", "development");
  const submit = vi.fn();
  const fetchPage = vi.fn(async () => Response.json({ exact: false, fetchedAt: new Date().toISOString(),
    source: "https://deals.airhint.com/cheapest-deals/return/CPH/LIS/2",
    rows: [{ depart: "2027-02-02", back: "2027-02-13", airline: "Ryanair", eur: 87 }] }));
  vi.stubGlobal("fetch", fetchPage);
  try {
    render(<SearchForm initial={{ ...defaultFormValues, destinationQuery: "Lissabon" }} onSubmit={submit} />);
    expect(fetchPage).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /hent flypriser/i }));
    expect(await screen.findByText(/andre datoer/i)).toBeTruthy();
    expect(screen.getByText(/87 EUR/)).toBeTruthy();
    expect(submit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/destination/i), { target: { value: "Mallorca" } });
    expect(screen.queryByText(/87 EUR/)).toBeNull();
  } finally { vi.unstubAllEnvs(); vi.unstubAllGlobals(); }
});
