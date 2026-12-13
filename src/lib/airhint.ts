import { z } from "zod";
import { parse } from "node-html-parser";

export function parseMonth(html: string, source: string) {
  const doc = parse(html);
  if (doc.querySelector('link[rel="canonical"]')?.getAttribute("href") !== source) return [];
  return doc.querySelectorAll('tr[data-trip="return"]').flatMap(row => {
    const button = row.querySelector("button.dg-book");
    const match = button?.getAttribute("onclick")?.match(/airhintBookUrl\('https:\/\/book\.airhint\.com\/book\/[A-Z0-9]+\/([A-Z]{3})\/([A-Z]{3})\/(\d{4}-\d\d-\d\d)\/(\d{4}-\d\d-\d\d)\/EUR\?price=(\d+)(?=&|')/);
    if (!match) return [];
    const [, from, to, depart, back, amount] = match;
    const airline = row.querySelector(".deal-listing-airline-name")?.text.trim();
    const eur = Number(amount);
    if (!airline || !source.endsWith(`/${from}/${to}/${Number(depart.slice(5, 7))}`)) return [];
    if (!z.iso.date().safeParse(depart).success || !z.iso.date().safeParse(back).success || back <= depart) return [];
    const dates = row.querySelectorAll(".deal-listing-date-line").map(el => el.text.trim());
    const label = (iso: string, year: boolean) => new Date(iso).toLocaleDateString("en-GB", {
      day: "numeric", month: "short", year: year ? "numeric" : undefined, timeZone: "UTC",
    }).replace("Sept", "Sep");
    if (row.getAttribute("data-date") !== depart || dates.length !== 2 ||
        dates[0] !== label(depart, false) || dates[1] !== label(back, true)) return [];
    if (!Number.isSafeInteger(eur) || eur <= 0 || row.getAttribute("data-sort-price") !== amount ||
        row.getAttribute("data-price") !== `${eur} €` || button?.text.trim() !== `${eur} €`) return [];
    return [{ depart, back, airline, eur }];
  });
}
