import { afterEach, expect, it, vi } from "vitest";
import { withTimeout } from "./utils";

afterEach(() => vi.useRealTimers());

it("clears the deadline after either resolution or rejection", async () => {
  vi.useFakeTimers();
  await expect(withTimeout(Promise.resolve(42), 100)).resolves.toBe(42);
  expect(vi.getTimerCount()).toBe(0);
  await expect(withTimeout(Promise.reject(new Error("failed")), 100)).rejects.toThrow("failed");
  expect(vi.getTimerCount()).toBe(0);
});
