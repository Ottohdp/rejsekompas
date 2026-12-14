import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { WishesPanel } from "./WishesPanel";

const allWishes = { pool: true, nearBeach: false, directFlight: false };

// The label text sits in a <div> inside <label>, which neither getByLabelText
// nor the accessible-name algorithm resolve here, so grab the checkbox from
// its wrapping label instead.
function checkbox(name: string): HTMLInputElement {
  const label = screen.getByText(name).closest("label");
  if (!label) throw new Error(`no label wrapping ${name}`);
  const input = label.querySelector("input");
  if (!input) throw new Error(`no input inside the ${name} label`);
  return input as HTMLInputElement;
}

it("renders the three wishes with their descriptions and reflects the state", () => {
  render(<WishesPanel wishes={allWishes} onChange={vi.fn()} />);

  expect(checkbox("Pool").checked).toBe(true);
  expect(checkbox("Nær stranden").checked).toBe(false);
  expect(checkbox("Direkte fly").checked).toBe(false);

  expect(screen.getByText("Prioritér hoteller med pool")).toBeTruthy();
  expect(screen.getByText("Prioritér korte afstande")).toBeTruthy();
  expect(screen.getByText("Prioritér direkte forbindelser")).toBeTruthy();
});

it("toggles a single wish and keeps the other two untouched", () => {
  const onChange = vi.fn();
  render(<WishesPanel wishes={allWishes} onChange={onChange} />);

  fireEvent.click(checkbox("Nær stranden"));

  expect(onChange).toHaveBeenCalledWith({ pool: true, nearBeach: true, directFlight: false });
});

it("can switch a wish off again", () => {
  const onChange = vi.fn();
  render(<WishesPanel wishes={allWishes} onChange={onChange} />);

  fireEvent.click(checkbox("Pool"));

  expect(onChange).toHaveBeenCalledWith({ pool: false, nearBeach: false, directFlight: false });
});

it("treats missing wish flags as off rather than crashing", () => {
  // The schema defaults these, but the panel guards with !! for safety.
  render(<WishesPanel wishes={{} as never} onChange={vi.fn()} />);

  expect(checkbox("Pool").checked).toBe(false);
  expect(checkbox("Nær stranden").checked).toBe(false);
  expect(checkbox("Direkte fly").checked).toBe(false);
});
