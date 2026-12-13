import { parse } from "node-html-parser";
import type { TravelSearchInputDTO } from "./validation";

export const hotelPage = "https://book.octorate.com/octobook/site/reservation/result.xhtml";
export const propertyId = "787593";

export function parseStay(html: string, input: TravelSearchInputDTO) {
  const doc = parse(html);
  const card = doc.querySelector(".RoomSection");
  const detail = card?.querySelector(".PriceDetail");
  if (!card || !detail) return null;
  const price = detail.querySelector(".price")?.text.trim().match(/^€(\d+),(\d{2})$/);
  const lines = detail.querySelectorAll("p").map(p => p.text.trim().replace(/\s+/g, " "));
  const tax = lines.find(text => text.startsWith("Tourist Tax"))?.match(/^Tourist Tax\s*(\d+\.\d{2}) EUR$/);
  if (!price || !tax) return null;
  const nights = (Date.parse(input.returnDate) - Date.parse(input.departureDate)) / 86400000;
  const amountEUR = Number(`${price[1]}.${price[2]}`);
  const taxEUR = Number(tax[1]);
  if (!Number.isFinite(amountEUR) || amountEUR <= 0 || !Number.isFinite(taxEUR)) return null;
  if (!doc.querySelector("title")?.text.startsWith("INT Lisboa Suites ") ||
      doc.querySelector('input[id="SiteHeader:codice"]')?.getAttribute("value") !== propertyId ||
      doc.querySelectorAll(".RoomSection").length !== 1 || card.querySelectorAll(".PriceDetail").length !== 1 ||
      detail.querySelectorAll(".price").length !== 1 || lines.filter(l => l.startsWith("Tourist Tax")).length !== 1 ||
      doc.querySelector("b.Green")?.text.trim() !== amountEUR.toLocaleString("en-US", { minimumFractionDigits: 2 })) return null;

  const dateLabel = (iso: string) => new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  }).replace("Sept", "Sep");
  const text = (selector: string) => card.querySelector(selector)?.structuredText.replace(/\s+/g, " ").trim();
  if (text(".arrival") !== `Check in ${dateLabel(input.departureDate)}` ||
      text(".departure") !== `Check out ${dateLabel(input.returnDate)}` ||
      !lines.includes(`${nights} Night${nights === 1 ? "" : "s"}`) ||
      !lines.includes(`${input.travelersAdults} Adult${input.travelersAdults === 1 ? "" : "s"}`)) return null;

  // The combined rate is already for both rooms. Never multiply a single-room rate.
  const name = text("h1");
  if (!card.querySelector('[title="Room only no refundable"]') || !card.text.includes("Not refundable")) return null;
  if (input.rooms === 2) {
    if (!name?.startsWith("2x Double Private Bathroom ") || !card.text.includes("Book together")) return null;
  } else if (input.rooms !== 1 || name !== "Double Private Bathroom" ||
             !detail.querySelector('option[value="1"]') || input.travelersAdults > 2) return null;
  return { amountEUR, taxEUR, nights };
}
