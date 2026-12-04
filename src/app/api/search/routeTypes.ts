import { z } from "zod";
import { travelSearchInputSchema } from "@/lib/validation";

export type ApiResponse<T> = {
  status: "ok" | "data_utilgængelig" | "error";
  proposals?: T;
  meta?: unknown;
  error?: string;
};

export const searchTripRequestSchema = travelSearchInputSchema;
export type SearchTripRequest = z.infer<typeof searchTripRequestSchema>;
