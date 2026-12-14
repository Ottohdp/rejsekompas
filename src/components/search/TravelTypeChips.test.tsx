import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { TravelTypeChips } from "./TravelTypeChips";
import { travelTypeOptions } from "./defaults";

it("renders one chip per travel type and marks the selected ones active", () => {
  render(<TravelTypeChips value={["Strand/sol", "Familie"]} onChange={vi.fn()} />);

  const chips = screen.getAllByRole("button");
  expect(chips).toHaveLength(travelTypeOptions.length);
  expect(chips.map(c => c.textContent)).toEqual(travelTypeOptions);

  // The active chip carries the inverted foreground/background classes.
  expect(chips[0].className).toContain("bg-foreground");
  expect(chips[1].className).toContain("bg-card");
});

it("adds a deselected type on click and reports the new value", () => {
  const onChange = vi.fn();
  render(<TravelTypeChips value={["Strand/sol"]} onChange={onChange} />);

  fireEvent.click(screen.getByText("City break"));

  expect(onChange).toHaveBeenCalledWith(["Strand/sol", "City break"]);
});

it("removes a selected type on click and reports the new value", () => {
  const onChange = vi.fn();
  render(<TravelTypeChips value={["Strand/sol", "Familie"]} onChange={onChange} />);

  fireEvent.click(screen.getByText("Strand/sol"));

  expect(onChange).toHaveBeenCalledWith(["Familie"]);
});

it("never reports more than the schema allows, five types", () => {
  const onChange = vi.fn();
  // Six selections are already over the limit; clicking an inactive chip
  // must still hand back at most five.
  render(
    <TravelTypeChips
      value={["Strand/sol", "City break", "All-inclusive", "Familie", "Romantik", "Strand/sol"]}
      onChange={onChange}
    />,
  );

  fireEvent.click(screen.getByText("Romantik"));

  const reported = onChange.mock.calls[0][0] as string[];
  expect(reported).toHaveLength(5);
});
