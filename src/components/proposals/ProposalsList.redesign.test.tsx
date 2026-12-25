import { render, screen, fireEvent, within } from "@testing-library/react";
import { expect, it } from "vitest";
import ProposalsList from "./ProposalsList";
import { ProposalComparison } from "@/components/proposal/ProposalComparison";
import { defaultFormValues as input } from "@/components/search/defaults";
import { listDestinations, offersForDates } from "@/lib/mockOffers";
import { scoreAndRankTrip } from "@/lib/scoring";
import type { TripProposal } from "@/lib/types";

const { flights, hotels } = offersForDates(input.departureDate, input.returnDate, "CPH");
const base = scoreAndRankTrip(input, listDestinations(), flights, hotels).proposals[0];
function sample(id: string, rating: number, reviews: number, direct: boolean, beachDistanceKm?: number): TripProposal {
  return {...base, id, isDemo:true, score:rating / 10, totalBasisDKK: 10000 + rating * 100,
    flight: {...base.flight, direct, bookingUrl:"https://flights.test/offer"},
    hotel: {...base.hotel, name:id, rating, reviewCount:reviews, beachDistanceKm, bookingUrl:"https://hotels.test/offer"}};
}
const proposals = [
  sample("Hotel A",9.6,100,true,0.2),
  sample("Hotel B",9.8,0,true),
  sample("Hotel C",8.5,50,false,0.4),
  sample("Hotel D",9.2,75,true,0.8),
];

it("shows only verified rating, direct flight and beach matches and resets without a request", () => {
  render(<ProposalsList proposals={proposals} budget={20000}/>);
  fireEvent.click(screen.getByLabelText(/Hotel 9\+/));
  fireEvent.click(screen.getByLabelText("Direkte fly"));
  fireEvent.click(screen.getByLabelText(/Højst 800/));
  expect(screen.getByText("2 af 4 forslag vises")).toBeTruthy();
  expect(screen.queryByRole("heading",{name:"Hotel B"})).toBeNull();
  expect(screen.queryByRole("heading",{name:"Hotel C"})).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"Nulstil filtre"}));
  expect(screen.getAllByRole("article")).toHaveLength(4);
});

it("sorts by basis cost and permits up to three explicit comparison selections", () => {
  render(<ProposalsList proposals={proposals} budget={20000} renderSaveAction={(p) => <button>Gem {p.id}</button>}/>);
  fireEvent.change(screen.getByLabelText("Sortér forslag"),{target:{value:"price"}});
  expect(within(screen.getAllByRole("article")[0]).getByRole("heading",{name:"Hotel C"})).toBeTruthy();
  for (const id of ["A","B","C"]) fireEvent.click(screen.getByLabelText(`Sammenlign Hotel ${id}`));
  expect((screen.getByLabelText("Sammenlign Hotel D") as HTMLInputElement).disabled).toBe(true);
  expect(screen.getByRole("table")).toBeTruthy();
  expect(screen.getByRole("button",{name:"Gem Hotel A"})).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"Ryd sammenligning"}));
  expect(screen.queryByRole("table")).toBeNull();
  expect((screen.getByLabelText("Sammenlign Hotel D") as HTMLInputElement).disabled).toBe(false);
});

it("comparison retains demo and unknown cost labels and does not mislabel flight URLs as hotel booking", () => {
  render(<ProposalComparison proposals={[{...proposals[0], bagageDKKTotal:undefined},proposals[1]]}/>);
  expect(screen.getAllByText("Demo – ikke bookbart")).toHaveLength(2);
  expect(screen.getByText("Ingen anmeldelser oplyst")).toBeTruthy();
  expect(screen.getAllByText("Ikke oplyst").length).toBeGreaterThan(0);
  expect(screen.queryAllByRole("link")).toHaveLength(0);
});

it("retains comparison selections hidden by a filter when a new one is selected", () => {
  render(<ProposalsList proposals={proposals} budget={20000}/>);
  fireEvent.click(screen.getByLabelText("Sammenlign Hotel A"));
  fireEvent.click(screen.getByLabelText("Sammenlign Hotel B"));
  fireEvent.click(screen.getByLabelText(/Hotel 9\+/));
  fireEvent.click(screen.getByLabelText("Sammenlign Hotel D"));
  const table = screen.getByRole("table");
  expect(within(table).getByText("Hotel A")).toBeTruthy();
  expect(within(table).getByText("Hotel B")).toBeTruthy();
  expect(within(table).getByText("Hotel D")).toBeTruthy();
  expect(screen.getByText(/1 valgt forslag skjult af filtre/)).toBeTruthy();
});
