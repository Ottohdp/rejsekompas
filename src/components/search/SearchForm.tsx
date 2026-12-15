"use client";

import { HotelCitySelect } from "./SunsetPrices";
import LocalPrices from "./LocalPrices";
import React, { useState } from "react";
import { TravelType } from "@/lib/types";
import { defaultFormValues } from "@/components/search/defaults";
import { WishesPanel } from "@/components/search/WishesPanel";
import { TravelTypeChips } from "@/components/search/TravelTypeChips";
import { BestDatesBanner } from "@/components/search/BestDatesBanner";
import { formatDateShortDa } from "@/lib/format";
import { SearchFormValues } from "@/components/search/defaults";

// Thailand-tørsæson: november til marts. Vis hint når brugeren søger Thailand
// uden for dette vindue.
const THAILAND_KEYWORDS = ["thailand", "phuket", "bangkok", "krabi", "samui", "chiang mai", "hua hin", "pattaya"];
const THAILAND_GOOD_MONTHS = new Set([11, 12, 1, 2, 3]);

function THAILAND_HINT(values: SearchFormValues): boolean {
  const q = values.destinationQuery?.toLowerCase() ?? "";
  const isThailand = THAILAND_KEYWORDS.some((k) => q.includes(k));
  if (!isThailand) return false;

  const departMonth = new Date(values.departureDate + "T00:00:00").getMonth() + 1;
  const returnMonth = new Date(values.returnDate + "T00:00:00").getMonth() + 1;
  // Hvis begge måneder er uden for tørsæsonen, vis hint
  const departGood = THAILAND_GOOD_MONTHS.has(departMonth);
  const returnGood = THAILAND_GOOD_MONTHS.has(returnMonth);
  return !departGood && !returnGood;
}

export default function SearchForm({
  initial,
  onSubmit,
  isSearching = false,
}: {
  initial?: Partial<SearchFormValues>;
  isSearching?: boolean;
  onSubmit: (values: SearchFormValues) => void;
}) {
  const [values, setValues] = useState<SearchFormValues>({
    ...defaultFormValues,
    ...initial,
    wishes: {
      ...defaultFormValues.wishes,
      ...(initial?.wishes ?? {}),
    },
  });

  const [lang, setLang] = useState(values.lang);

  const hasTravelType = values.travelTypes && values.travelTypes.length > 0;

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!hasTravelType || isSearching) {
      return;
    }
    onSubmit(values);
  };

  return (
    <form className="travel-search" onSubmit={handleSubmit} aria-label="Søg efter fly og hotel">
      <div className="travel-search-grid">
        <div className="travel-destination">
          <label htmlFor="destination" className="text-sm font-medium">Destination (by/land)</label>
          <input
            id="destination"
            aria-describedby="destination-help"
            value={values.destinationQuery}
            onChange={(e) =>
              setValues((v) => ({ ...v, destinationQuery: e.target.value }))
            }
            className="mt-1 w-full border border-border rounded-lg px-3 py-2 bg-background"
            placeholder="fx Gran Canaria"
          />
        </div>

        <div className="travel-form-date-field">
          <label htmlFor="departure" className="text-sm font-medium">Afrejsedato</label>
          <input
            id="departure"
            type="date"
            value={values.departureDate}
            onChange={(e) => setValues((v) => ({ ...v, departureDate: e.target.value }))}
            className="mt-1 w-full border border-border rounded-lg px-3 py-2 bg-background"
          />
        </div>

        <div className="travel-form-date-field">
          <label htmlFor="return" className="text-sm font-medium">Returdato</label>
          <input
            id="return"
            type="date"
            value={values.returnDate}
            onChange={(e) => setValues((v) => ({ ...v, returnDate: e.target.value }))}
            className="mt-1 w-full border border-border rounded-lg px-3 py-2 bg-background"
          />
        </div>

        <div className="travel-form-budget">
          <label htmlFor="search-budget" className="text-sm font-medium">Samlet budget (kr.)</label>
          <input
            id="search-budget"
            type="number"
            min={0}
            value={values.budgetBasisFlightHotelDKK}
            onChange={(e) => setValues((v) => ({ ...v, budgetBasisFlightHotelDKK: Number(e.target.value) }))}
            className="mt-1 w-full border border-border rounded-lg px-3 py-2 bg-background"
            aria-describedby="budget-help"
          />
        </div>
        {THAILAND_HINT(values) && (
          <div className="travel-season-hint">
            <strong>💡 Godt valg af periode for Thailand:</strong> Tørsæsonen er november–marts med solrigt vejr og lavere risiko for regn. Vælg datoer i dette vindue for det bedste strandvejr.
          </div>
        )}
        <button type="submit" disabled={!hasTravelType || isSearching} className="travel-submit">
          {isSearching ? "Søger …" : "Søg rejser"} <span aria-hidden="true">→</span>
        </button>
      </div>
      <p className="travel-search-help" id="destination-help">Søg uden destinationsfilter ved at lade feltet stå tomt.</p>
        <details className="travel-advanced">
          <summary>Flere søgevalg</summary>
          <div className="travel-options">
            <div>
              <label htmlFor="origin" className="text-sm font-medium">Afrejselufthavn (kode)</label>
              <input
                id="origin"
                value={values.fromAirportCode}
                onChange={(e) =>
                  setValues((v) => ({ ...v, fromAirportCode: e.target.value.toUpperCase().slice(0, 3) }))
                }
                className="mt-1 w-full border border-border rounded-lg px-3 py-2 bg-background"
                placeholder="CPH"
              />
            </div>
            <div className="flex gap-2 items-center">
              <button
                type="button"
                onClick={() => {
                  setLang("da");
                  setValues((v) => ({ ...v, lang: "da" }));
                }}
                className={
                  lang === "da"
                    ? "px-3 py-1 rounded-lg text-xs border border-border bg-foreground text-background"
                    : "px-3 py-1 rounded-lg text-xs border border-border bg-background text-foreground"
                }
              >
                Dansk
              </button>
              <button
                type="button"
                onClick={() => {
                  setLang("en");
                  setValues((v) => ({ ...v, lang: "en" }));
                }}
                className={
                  lang === "en"
                    ? "px-3 py-1 rounded-lg text-xs border border-border bg-foreground text-background"
                    : "px-3 py-1 rounded-lg text-xs border border-border bg-background text-foreground"
                }
              >
                English
              </button>
            </div>

            <div className="travel-form-wide travel-form-dates md:col-span-2">
              <label className="text-sm font-medium">Datoer</label>
              <div className="flex flex-wrap gap-3 items-center mt-2">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="radio"
                    name="dateMode"
                    value="fixed"
                    checked={values.dateMode === "fixed"}
                    onChange={() => setValues((v) => ({ ...v, dateMode: "fixed", flexDays: 0 }))}
                  />
                  <span className="text-sm font-medium">Faste datoer</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="radio"
                    name="dateMode"
                    value="flex"
                    checked={values.dateMode === "flex"}
                    onChange={() => setValues((v) => ({ ...v, dateMode: "flex", flexDays: 3 }))}
                  />
                  <span className="text-sm font-medium">Fleksibel ±</span>
                </label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  aria-label="Antal fleksible dage"
                  value={values.flexDays ?? 3}
                  disabled={values.dateMode !== "flex"}
                  onChange={(e) => setValues((v) => ({ ...v, flexDays: Number(e.target.value) }))}
                  className="w-16 border border-border rounded-lg px-3 py-2 bg-background disabled:opacity-50"
                />
                <span className="text-xs text-muted-foreground">{values.dateMode === "flex" ? "dage" : ""}</span>
              </div>
              <div className={`text-xs text-muted-foreground mt-1 ${values.dateMode === "flex" ? "text-foreground" : "opacity-50"}`}>
                {values.dateMode === "flex"
                  ? `Tester ±${values.flexDays ?? 3} dage med demodata.`
                  : "Søger kun de præcist valgte datoer."}
              </div>
              {values.dateMode === "flex" && values.destinationQuery && (
                <BestDatesBanner
                  departureDate={values.departureDate}
                  returnDate={values.returnDate}
                  flexDays={values.flexDays ?? 3}
                  destinationId={values.destinationId ?? undefined}
                />
              )}
            </div>

            <div>
              <label htmlFor="adults" className="text-sm font-medium">Antal voksne</label>
              <input
                id="adults"
                type="number"
                min={1}
                max={9}
                value={values.travelersAdults}
                onChange={(e) => setValues((v) => ({ ...v, travelersAdults: Number(e.target.value) }))}
                className="mt-1 w-full border border-border rounded-lg px-3 py-2 bg-background"
              />
            </div>

            <div>
              <label htmlFor="rooms" className="text-sm font-medium">Antal værelser</label>
              <input
                id="rooms"
                type="number"
                min={1}
                max={9}
                value={values.rooms}
                onChange={(e) => setValues((v) => ({ ...v, rooms: Number(e.target.value) }))}
                className="mt-1 w-full border border-border rounded-lg px-3 py-2 bg-background"
              />
            </div>

            <div className="travel-form-wide travel-form-types md:col-span-2">
              <label className="text-sm font-medium">Rejsetype</label>
              <TravelTypeChips
                value={values.travelTypes as unknown as string[]}
                onChange={(next) => {
                  const asTypes = next.filter((t): t is TravelType =>
                    (['Strand/sol','City break','All-inclusive','Familie','Romantik'] as TravelType[]).includes(t as TravelType)
                  );
                  setValues((v) => ({ ...v, travelTypes: asTypes.slice(0, 5) }));
                }}
              />
              {!hasTravelType && (
                <div className="text-xs text-destructive mt-1">
                  Vælg mindst én rejsetype.
                </div>
              )}
            </div>

            <div className="travel-form-wide travel-form-wishes md:col-span-2">
              <label className="text-sm font-medium">Ønsker</label>
              <div className="mt-2">
                <WishesPanel wishes={values.wishes} onChange={(w) => setValues((v) => ({ ...v, wishes: w }))} />
                <label className="mt-3 flex items-start gap-3 text-sm font-medium cursor-pointer">
                  <input
                    className="mt-1"
                    type="checkbox"
                    checked={values.requireWishes ?? false}
                    aria-describedby="strict-wishes-help"
                    onChange={(e) => setValues((v) => ({ ...v, requireWishes: e.target.checked }))}
                  />
                  Gør afkrydsede ønsker til faste krav
                </label>
                <p id="strict-wishes-help" className="mt-1 text-xs text-muted-foreground">
                  Ved fast strandkrav vises kun hoteller højst 800 m fra stranden, og kun når afstanden er oplyst.
                </p>
              </div>
            </div>

          </div>
        </details>
      <p className="travel-search-help" id="budget-help">
        Budget for fly og hotel. Bagage, transfer, måltider og afgifter kan være ukendte.
        {values.dateMode === "flex" && ` Fleksible datoer: ${formatDateShortDa(values.departureDate)} – ${formatDateShortDa(values.returnDate)} (±${values.flexDays} dage).`}
      </p>
      {process.env.NODE_ENV === "development" && <>
        <HotelCitySelect query={values.destinationQuery} onSelect={destinationQuery =>
          setValues(v => ({ ...v, destinationQuery, destinationId: undefined }))} />
        <LocalPrices key={JSON.stringify(values)} values={values} />
      </>}
    </form>
  );
}
