import { TravelSearchInputDTO } from "@/lib/validation";
import { TravelType } from "@/lib/types";

export type SearchFormValues = TravelSearchInputDTO;

export const defaultFormValues: SearchFormValues = {
  lang: "da",
  dateMode: "fixed",
  departureDate: "2027-02-10",
  returnDate: "2027-02-17",
  flexDays: 3,
  fromAirportCode: "CPH",
  destinationQuery: "",
  destinationId: undefined,
  travelersAdults: 2,
  rooms: 1,
  budgetBasisFlightHotelDKK: 15000,
  travelTypes: ["Strand/sol"],
  wishes: {
    pool: true,
    nearBeach: false,
    directFlight: false,
  },
  hotelDirectMatchStrict: true,
};

export const travelTypeOptions: TravelType[] = [
  "Strand/sol",
  "City break",
  "All-inclusive",
  "Familie",
  "Romantik",
];
