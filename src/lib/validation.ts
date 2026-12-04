import { z } from "zod";

export const travelTypeSchema = z
  .enum(["Strand/sol", "City break", "All-inclusive", "Familie", "Romantik"]);

export const wishesSchema = z.object({
  pool: z.boolean().optional().default(false),
  nearBeach: z.boolean().optional().default(false),
  directFlight: z.boolean().optional().default(false),
});

export const travelSearchInputSchema = z.object({
  lang: z.enum(["da", "en"]),
  dateMode: z.enum(["fixed", "flex"]),
  departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  flexDays: z.number().int().min(0).optional(),

  fromAirportCode: z.string().min(2),
  destinationQuery: z.string().min(0),
  destinationId: z.union([z.string(), z.null()]).optional(),

  travelersAdults: z.number().int().min(1).max(9),
  rooms: z.number().int().min(1).max(9),
  budgetBasisFlightHotelDKK: z.number().min(0),

  travelTypes: z.array(travelTypeSchema).min(1).max(5),
  wishes: wishesSchema,

  hotelDirectMatchStrict: z.boolean().default(true),
});

export type TravelSearchInputDTO = z.infer<typeof travelSearchInputSchema>;
