// Local price references only. No demo destinations or provider IDs are added.
const airports = new Map<string, string>([
  ["brussels", "BRU"], ["bruxelles", "BRU"], ["budapest", "BUD"],
  ["bucharest", "OTP"], ["bukarest", "OTP"], ["edinburgh", "EDI"],
  ["hamburg", "HAM"], ["hamborg", "HAM"], ["copenhagen", "CPH"],
  ["københavn", "CPH"], ["lisbon", "LIS"], ["lisboa", "LIS"],
  ["lissabon", "LIS"], ["ljubljana", "LJU"], ["verona", "VRN"],
]);

export function hotelAirport(query: string): string | undefined {
  return airports.get(query.trim().toLowerCase());
}