import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import TripEstimate, { BestEstimate } from "./TripEstimate";
import { defaultFormValues } from "./defaults";

const values = { ...defaultFormValues, destinationQuery: "Lissabon" };
const flight = { depart: "2027-02-10", back: "2027-02-17", airline: "TAP", eur: 100, price: 0, url: "" };

it("renders nothing without a flight", () => {
  const { container } = render(
    <TripEstimate values={values} city="Lissabon" nights={7} amount={450} />,
  );
  expect(container.textContent).toBe("");
});

it("renders the total in EUR when no exchange rate is supplied", () => {
  render(
    <TripEstimate values={values} flight={flight} city="Lissabon" nights={7} amount={450} />,
  );
  // 100 EUR x 2 adults x 1 + 450 = 650 EUR.
  expect(screen.getByText(/Fly \+ hotel: 650 EUR/)).toBeTruthy();
  expect(screen.getByText(/Octorate: 450 EUR/)).toBeTruthy();
});

it("renders the total in DKK and shows the rate when one is supplied", () => {
  render(
    <TripEstimate
      values={values}
      flight={flight}
      city="Lissabon"
      nights={7}
      amount={450}
      dkkPerEuro={7.5}
    />,
  );
  // 100 x 2 x 7.5 + 450 = 1.950 DKK.
  expect(screen.getByText(/Fly \+ hotel: 1.950 DKK/)).toBeTruthy();
  expect(screen.getByText(/kurs 7,5/)).toBeTruthy();
  expect(screen.getByText(/Sunset: 450 DKK/)).toBeTruthy();
});

it("returns nothing when the city does not match the searched one", () => {
  const { container } = render(
    <TripEstimate values={values} flight={flight} city="Rom" nights={7} amount={450} />,
  );
  expect(container.textContent).toBe("");
});

it("returns nothing when the nights disagree with the searched dates", () => {
  // The dates span seven nights; six is a mismatched stay.
  const { container } = render(
    <TripEstimate values={values} flight={flight} city="Lissabon" nights={6} amount={450} />,
  );
  expect(container.textContent).toBe("");
});

it("returns nothing for a non-positive or non-finite amount", () => {
  for (const amount of [0, -5, Number.NaN]) {
    const { container } = render(
      <TripEstimate values={values} flight={flight} city="Lissabon" nights={7} amount={amount} />,
    );
    expect(container.textContent, String(amount)).toBe("");
  }
});

it("returns nothing when the exchange rate is zero or negative", () => {
  for (const dkkPerEuro of [0, -1]) {
    const { container } = render(
      <TripEstimate
        values={values}
        flight={flight}
        city="Lissabon"
        nights={7}
        amount={450}
        dkkPerEuro={dkkPerEuro}
      />,
    );
    expect(container.textContent, String(dkkPerEuro)).toBe("");
  }
});

it("picks the cheapest confirmed stay and names it", () => {
  render(
    <BestEstimate
      values={values}
      flight={flight}
      dkkPerEuro={7.5}
      sunset={{ hotel: "Alfa", totalDkk: 4500, nights: 7 }}
      stay={{ amountEUR: 450, nights: 7 }}
    />,
  );
  // 100 x 2 x 7.5 + 4500 = 6000 DKK vs 100 x 2 x 7.5 + 450 x 7.5 = 4875 DKK.
  expect(screen.getByText(/Billigste overslag: INT Lisboa Suites · 4.875 DKK/)).toBeTruthy();
});

it("prefers the Sunset stay when it is cheaper", () => {
  render(
    <BestEstimate
      values={values}
      flight={flight}
      dkkPerEuro={7.5}
      sunset={{ hotel: "Alfa", totalDkk: 1500, nights: 7 }}
      stay={{ amountEUR: 450, nights: 7 }}
    />,
  );
  // 100 x 2 x 7.5 + 1500 = 3000 DKK vs 4875 DKK.
  expect(screen.getByText(/Billigste overslag: Alfa · 3.000 DKK/)).toBeTruthy();
});

it("renders nothing when no stay is confirmed", () => {
  const { container } = render(
    <BestEstimate values={values} flight={flight} dkkPerEuro={7.5} />,
  );
  expect(container.textContent).toBe("");
});
