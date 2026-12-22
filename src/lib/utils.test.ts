import { afterEach, describe, expect, it, vi } from "vitest";
import { clamp01, withTimeout } from "./utils";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("clamp01", () => {
  it("passes a value inside the range through untouched", () => {
    expect(clamp01(0.5)).toBe(0.5);
    expect(clamp01(0)).toBe(0);
    expect(clamp01(1)).toBe(1);
  });

  it("clamps values below zero up to zero", () => {
    expect(clamp01(-0.001)).toBe(0);
    expect(clamp01(-99)).toBe(0);
  });

  it("clamps values above one down to one", () => {
    expect(clamp01(1.001)).toBe(1);
    expect(clamp01(99)).toBe(1);
  });

  it("maps non-finite numbers to zero", () => {
    expect(clamp01(Number.NaN)).toBe(0);
    // Infinity is not finite, so it collapses to 0 rather than to 1.
    expect(clamp01(Number.POSITIVE_INFINITY)).toBe(0);
    expect(clamp01(Number.NEGATIVE_INFINITY)).toBe(0);
  });
});

describe("withTimeout", () => {
  it("resolves with the wrapped promise's value when it wins", async () => {
    await expect(withTimeout(Promise.resolve("fast"), 1000)).resolves.toBe("fast");
  });

  it("rejects with the wrapped promise's error when it loses", async () => {
    const failing = Promise.reject(new Error("boom"));
    await expect(withTimeout(failing, 1000)).rejects.toThrow("boom");
  });

  it("rejects with a labelled message when the deadline passes first", async () => {
    vi.useFakeTimers();

    const never = new Promise(() => {});
    const pending = withTimeout(never, 50, "fetch");

    const assertion = expect(pending).rejects.toThrow("fetch timed out after 50ms");
    await vi.advanceTimersByTimeAsync(51);
    await assertion;
  });

  it("does not fire the timeout once the promise settles", async () => {
    vi.useFakeTimers();
    await expect(withTimeout(Promise.resolve(42), 100)).resolves.toBe(42);
    expect(vi.getTimerCount()).toBe(0);
    await expect(withTimeout(Promise.reject(new Error("failed")), 100)).rejects.toThrow("failed");
    expect(vi.getTimerCount()).toBe(0);
  });
});
