import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, renderHook, screen, act } from "@testing-library/react";
import type { TripProposal } from "@/lib/types";
import { MAX_SAVED, SAVED_KEY, parseSaved, proposalKey, toSaved } from "./savedProposals";
import { SavedProposals, useSavedProposals } from "./SavedProposals";

const proposal = { id: "p", destinationId: "d", destinationLabel: "Mallorca",
  hotel: { id: "h", name: "Hotel Eksempel", bookingUrl: "https://example.test/secret?token=fixture-only-token", quote: { provider: "fixture" } },
  flight: { id: "f", departDate: "2027-03-01", returnDepartDate: "2027-03-08", quote: { provider: "fixture" } },
  totalBasisDKK: 10000, isDemo: false, priceStatus: "indicative" } as TripProposal;

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("saved proposal projection", () => {
  it("only keeps historical display fields, not source URLs", () => {
    const item = toSaved(proposal, 123);
    expect(item).toMatchObject({ destination: "Mallorca", demo: false, total: 10000, savedAt: 123 });
    expect(JSON.stringify(item)).not.toContain("example.test");
    expect(toSaved({ ...proposal, isDemo: undefined })?.demo).toBe(true);
    expect(proposalKey({ ...proposal, id: "ephemeral" })).toBe(proposalKey(proposal));
  });
  it("validates malformed storage, invalid dates and negative prices, caps/dedupes", () => {
    const item = toSaved(proposal)!;
    expect(parseSaved("{")).toEqual([]);
    expect(parseSaved(JSON.stringify([{ ...item, departure: "2027-02-31" }, { ...item, total: -1 }, item, item]))).toEqual([item]);
    expect(parseSaved(JSON.stringify(Array.from({ length: 60 }, (_, i) => ({ ...item, key: "key" + i })))).length).toBe(MAX_SAVED);
  });
  it("persists toggle, reload and removal", () => {
    const a = renderHook(() => useSavedProposals());
    act(() => a.result.current.toggle(proposal));
    expect(a.result.current.isSaved(proposal)).toBe(true);
    expect(parseSaved(localStorage.getItem(SAVED_KEY))).toHaveLength(1);
    a.unmount();
    const b = renderHook(() => useSavedProposals());
    expect(b.result.current.isSaved(proposal)).toBe(true);
    act(() => b.result.current.toggle(proposal));
    expect(b.result.current.saved).toHaveLength(0);
  });
  it("retains in-memory list when storage writes fail", () => {
    const a = renderHook(() => useSavedProposals());
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    act(() => a.result.current.toggle(proposal));
    expect(a.result.current.saved).toHaveLength(1);
    expect(a.result.current.storageUnavailable).toBe(true);
  });
  it("labels the saved price as historical and supports removal", () => {
    const onRemove = vi.fn();
    render(<SavedProposals saved={[toSaved(proposal)!]} onRemove={onRemove} onClear={vi.fn()} />);
    expect(screen.getByText("Tidligere pris · ikke booket")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Fjern Hotel Eksempel fra ønskeliste" }));
    expect(onRemove).toHaveBeenCalledWith(proposalKey(proposal));
  });
});
