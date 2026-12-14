import { parse } from "node-html-parser";
import type { Property } from "./hotelCatalog";
import type { TravelSearchInputDTO } from "./validation";

export type Rate = { amountEUR: number; taxEUR: number | null; label: string; nights: number };
const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
}).replace("Sept", "Sep");

export function readRates(html: string, input: TravelSearchInputDTO, hotel: Property): Rate | null {
  const doc = parse(html);
  doc.querySelectorAll("script,style,noscript").forEach(el => el.remove());
  const nights = (Date.parse(input.returnDate) - Date.parse(input.departureDate)) / 86400000;
  const title = clean(doc.querySelector("title")?.text ?? "").replace(/\\'/g, "'");
  if (doc.querySelector('input[id="SiteHeader:codice"]')?.getAttribute("value") !== hotel.id ||
      !title.endsWith(" - Official Website") || title.split(" - Official Website")[0].replace(/ MÃE$/, "") !== hotel.name ||
      !Number.isInteger(nights) || nights < 1) return null;
  const offers: Rate[] = [];
  // An engine can advertise different properties (even cities) under the same title.
  // The Lisbon site's own room inventory lives under a separately verified branch.

  const branch = hotel.id === "787593" ? doc.querySelector(".OtherSolution#head502584") : null;
  const cards = doc.querySelectorAll(".HotelResults .RoomSection").filter(c => !c.closest(".OtherSolution"));
  if (branch && clean(branch.text).startsWith("INT LISBON SUITES")) cards.push(...branch.querySelectorAll(".RoomSection"));
  for (const card of cards) {
    const head = card.querySelector(".RoomHeader");
    const price = head?.querySelector(".price");
    const amount = price?.text.trim().match(/^€(\d+),(\d{2})$/);
    if (!head || !price?.parentNode || !amount) continue;
    const label = clean(head.querySelector("h1")?.text ?? "");
    const lines = price.parentNode.querySelectorAll("p").map(p => clean(p.text));
    const tax = lines.find(s => s.startsWith("Tourist Tax"))?.match(/^Tourist Tax\s*(\d+\.\d{2}) EUR$/);
    const amountEUR = Number(`${amount[1]}.${amount[2]}`);
    if (!Number.isFinite(amountEUR) || amountEUR <= 0 || !label || head.querySelectorAll(".price").length !== 1) continue;
    if (clean(head.querySelector(".arrival")?.structuredText ?? "") !== `Check in ${date(input.departureDate)}` ||
        clean(head.querySelector(".departure")?.structuredText ?? "") !== `Check out ${date(input.returnDate)}` ||
        !lines.includes(`${nights} Night${nights === 1 ? "" : "s"}`) ||
        !lines.includes(`${input.travelersAdults} Adult${input.travelersAdults === 1 ? "" : "s"}`)) continue;
    if (lines.some(l => l.startsWith("Tourist Tax")) && (!tax || !Number.isFinite(Number(tax[1])))) continue;
    const summary = clean(price.parentNode.text);
    const average = summary.match(/Avg \/ Night €(\d+\.\d{2})/);
    if (summary.includes("Avg / Night") && (!average || Math.abs(Number(average[1]) - amountEUR / nights) > 0.011)) continue;
    if (/dorm|bed in|bunk|shared room|posto letto/i.test(label)) continue;
    // Never derive a group price by multiplying a room rate or a dorm bed.
    if (input.rooms === 2) {
      const scope = clean(price.parentNode.querySelector("strong")?.text ?? "");
      if (scope !== "Amount" || !/^2x /i.test(label) || !clean(card.text).includes("Book together")) continue;
      if (/(?:\bper\b|\/)\s*(?:room|guest|person|adult|night|bed)\b/i.test(clean(price.parentNode.structuredText).replace(/Avg \/ Night €\d+\.\d{2}/, ""))) continue;
    } else {
      // The engine labels the selector either "1 Room" or "1 Room/s" depending
      // on the property. Both mean a single room; anything else stays rejected.
      const single = card.querySelectorAll('option[value="1"]')
        .some(o => /^(?:1 Room|1 Room\/s)$/.test(clean(o.text)));
      if (input.rooms !== 1 || /^\d+x /i.test(label) || card.text.includes("Book together") ||
          !(single || (card.text.includes("Only 1 Room Left!") && card.text.includes("Continue")))) continue;
    }
    offers.push({ amountEUR, taxEUR: tax ? Number(tax[1]) : null, label, nights });
  }
  return offers.sort((a,b) => a.amountEUR - b.amountEUR)[0] ?? null;
}
