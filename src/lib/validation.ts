import { z } from "zod";

export const travelTypeSchema = z
  .enum(["Strand/sol", "City break", "All-inclusive", "Familie", "Romantik"]);

export const wishesSchema = z.object({
  pool: z.boolean().optional().default(false),
  nearBeach: z.boolean().optional().default(false),
  directFlight: z.boolean().optional().default(false),
});

export const MAX_FLEX_DAYS = 30;

export const travelSearchInputSchema = z.object({
  lang: z.enum(["da", "en"]),
  dateMode: z.enum(["fixed", "flex"]),
  departureDate: z.iso.date({ error: "Vælg en gyldig afrejsedato." }),
  returnDate: z.iso.date({ error: "Vælg en gyldig returdato." }),
  flexDays: z.number({ error: "Angiv antal fleksible dage." }).int().min(0).max(MAX_FLEX_DAYS, `Vælg højst ${MAX_FLEX_DAYS} fleksible dage.`).optional(),

  fromAirportCode: z.string().trim().regex(/^[A-Za-z]{3}$/, "Indtast en lufthavnskode på tre bogstaver, f.eks. CPH.").toUpperCase(),
  destinationQuery: z.string().min(0),
  destinationId: z.union([z.string(), z.null()]).optional(),

  travelersAdults: z.number().int().min(1).max(9),
  rooms: z.number().int().min(1).max(9),
  budgetBasisFlightHotelDKK: z.number().min(0),

  travelTypes: z.array(travelTypeSchema).min(1).max(5),
  wishes: wishesSchema,
  requireWishes: z.boolean().optional(),

  hotelDirectMatchStrict: z.boolean().default(true),
}).refine(({ departureDate, returnDate }) => returnDate > departureDate, {
  path: ["returnDate"],
  message: "Returdatoen skal være efter afrejsedatoen.",
});

export type TravelSearchInputDTO = z.infer<typeof travelSearchInputSchema>;
