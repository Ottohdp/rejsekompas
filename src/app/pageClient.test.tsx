import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import HomePage from "./pageClient";

afterEach(() => vi.unstubAllGlobals());

it("does not show an error or zero results before a visitor searches", () => {
  render(<HomePage />);
  expect(screen.queryAllByText(/data utilgængelige|viser 0 forslag/i)).toHaveLength(0);
});

it("invites the user to retry when the API fails", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
  const { container } = render(<HomePage />);
  fireEvent.submit(container.querySelector("form")!);
  expect((await screen.findByRole("alert")).textContent).toMatch(/prøv igen/i);
});

it("distinguishes no matches from an API failure", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ status: "data_utilgængelig", proposals: [] })));
  const { container } = render(<HomePage />);
  fireEvent.submit(container.querySelector("form")!);
  expect(await screen.findByText(/ingen forslag matcher/i)).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});
