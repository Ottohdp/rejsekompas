import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import SearchForm from "./SearchForm";
import { defaultFormValues } from "./defaults";

// Prod mode keeps HotelCitySelect and LocalPrices out of the render, so these
// tests exercise only the form's own controls.
afterEach(() => vi.unstubAllEnvs());

function setup(onSubmit = vi.fn()) {
  render(<SearchForm onSubmit={onSubmit} />);
  return onSubmit;
}

it("starts on fixed dates with the flex-day input disabled", () => {
  setup();

  expect((screen.getByLabelText("Faste datoer") as HTMLInputElement).checked).toBe(true);
  expect((screen.getByLabelText("Fleksibel ±") as HTMLInputElement).checked).toBe(false);
  expect((screen.getByLabelText("Antal fleksible dage") as HTMLInputElement).disabled).toBe(true);
  expect(screen.getByText("Søger kun de præcist valgte datoer.")).toBeTruthy();
});

it("switches to flexible dates, enables the day input and updates the help text", () => {
  setup();

  fireEvent.click(screen.getByLabelText("Fleksibel ±"));

  expect((screen.getByLabelText("Fleksibel ±") as HTMLInputElement).checked).toBe(true);
  expect((screen.getByLabelText("Antal fleksible dage") as HTMLInputElement).disabled).toBe(false);
  expect(screen.getByText("Tester ±3 dage med demodata.")).toBeTruthy();
  // The budget help gains the date range once the mode is flexible.
  expect(screen.getByText(/Fleksible datoer: .* \(±3 dage\)/)).toBeTruthy();
});

it("switching back to fixed dates disables the day input again", () => {
  setup();

  fireEvent.click(screen.getByLabelText("Fleksibel ±"));
  fireEvent.click(screen.getByLabelText("Faste datoer"));

  expect((screen.getByLabelText("Antal fleksible dage") as HTMLInputElement).disabled).toBe(true);
  expect(screen.getByText("Søger kun de præcist valgte datoer.")).toBeTruthy();
});

it("changes the day count only while flexible", () => {
  setup();

  // Fixed mode ignores the count, so switch first.
  fireEvent.click(screen.getByLabelText("Fleksibel ±"));
  fireEvent.change(screen.getByLabelText("Antal fleksible dage"), { target: { value: "5" } });
  expect(screen.getByText("Tester ±5 dage med demodata.")).toBeTruthy();

  // Back to fixed: the input is disabled and the count is ignored.
  fireEvent.click(screen.getByLabelText("Faste datoer"));
  expect(screen.getByText("Søger kun de præcist valgte datoer.")).toBeTruthy();
});

it("offers both languages and marks the active one", () => {
  setup();

  const dansk = screen.getByRole("button", { name: "Dansk" });
  const english = screen.getByRole("button", { name: "English" });

  expect(dansk.className).toContain("bg-foreground");
  expect(english.className).toContain("bg-background");

  fireEvent.click(english);

  expect(english.className).toContain("bg-foreground");
  expect(dansk.className).toContain("bg-background");
});

it("uppercases and truncates the origin airport code to three letters", () => {
  setup();

  const origin = screen.getByLabelText("Afrejselufthavn (kode)") as HTMLInputElement;
  fireEvent.change(origin, { target: { value: "cphx" } });

  expect(origin.value).toBe("CPH");
});

it("keeps the entered values when submitting", () => {
  const onSubmit = setup();

  fireEvent.change(screen.getByLabelText("Destination (by/land)"), { target: { value: "Rom" } });
  fireEvent.change(screen.getByLabelText("Antal voksne"), { target: { value: "3" } });
  fireEvent.submit(document.querySelector("form")!);

  expect(onSubmit).toHaveBeenCalledWith(
    expect.objectContaining({ destinationQuery: "Rom", travelersAdults: 3 }),
  );
});

it("does not submit while a search is already running", () => {
  const onSubmit = vi.fn();
  render(<SearchForm onSubmit={onSubmit} isSearching />);

  expect(screen.getByRole("button", { name: /Søger …/ }).hasAttribute("disabled")).toBe(true);
  fireEvent.submit(document.querySelector("form")!);
  expect(onSubmit).not.toHaveBeenCalled();
});

it("merges initial values over the defaults, including nested wishes", () => {
  render(
    <SearchForm
      onSubmit={vi.fn()}
      initial={{ destinationQuery: "Rom", wishes: { ...defaultFormValues.wishes, nearBeach: true } }}
    />,
  );

  expect((screen.getByLabelText("Destination (by/land)") as HTMLInputElement).value).toBe("Rom");
  // The nested nearBeach override lands, and unmentioned flags keep defaults.
  const nearBeach = screen.getByText("Nær stranden").closest("label")!
    .querySelector("input") as HTMLInputElement;
  const pool = screen.getByText("Pool").closest("label")!
    .querySelector("input") as HTMLInputElement;
  expect(nearBeach.checked).toBe(true);
  expect(pool.checked).toBe(defaultFormValues.wishes.pool);
});
