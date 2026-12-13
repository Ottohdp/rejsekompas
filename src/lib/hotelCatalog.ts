import catalog from "./hotels.json";

export const hotels = catalog;
export type Property = typeof hotels[number];
const aliases = new Map(Object.entries({
  roma: "rom", rome: "rom", florence: "firenze", venice: "venedig", venezia: "venedig",
  naples: "napoli", milan: "milano", turin: "torino", lisbon: "lissabon", lisboa: "lissabon",
}));
export function byCity(query: string) {
  const key = query.trim().toLowerCase();
  return hotels.filter(h => h.city.toLowerCase() === (aliases.get(key) ?? key));
}
