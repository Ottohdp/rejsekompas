"use client";

import React, { useMemo, useState } from "react";
import { DestinationAtlas } from "@/components/atlas/DestinationAtlas";
import { TravelType } from "@/lib/types";
import { defaultFormValues } from "@/components/search/defaults";
import { WishesPanel } from "@/components/search/WishesPanel";
import { TravelTypeChips } from "@/components/search/TravelTypeChips";
import { formatDateShortDa } from "@/lib/format";
import { SearchFormValues } from "@/components/search/defaults";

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

  const title = useMemo(() => {
    return lang === "da" ? "Din søgning" : "Your search";
  }, [lang]);

  return (
    <>
    <DestinationAtlas onChoose={(name) => {
      setValues((v) => ({ ...v, destinationQuery: name, destinationId: undefined }));
      document.getElementById("destination")?.focus();
    }} />
    <div id="soegning" className="travel-search border border-border rounded-2xl p-5 bg-card">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-xl font-bold">{title}</h2>
          <div className="text-sm text-muted-foreground mt-1">
            Sammensæt fly og hotel.
          </div>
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
      </div>

      <form
        className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4"
        onSubmit={handleSubmit}
      >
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

        <div>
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
          <div id="destination-help" className="text-xs text-muted-foreground mt-1">
            Søg uden destinationsfilter ved at lade feltet stå tomt.
          </div>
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

        <details className="travel-advanced travel-form-wide">
          <summary>Rejsende, fleksible datoer og ønsker</summary>
          <div className="travel-options">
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
                  max={7}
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
        <div className="travel-form-wide travel-form-budget md:col-span-2">
          <label htmlFor="search-budget" className="text-sm font-medium">Samlet budget (basis fly + hotel)</label>
          <input
            id="search-budget"
            type="number"
            min={0}
            value={values.budgetBasisFlightHotelDKK}
            onChange={(e) => setValues((v) => ({ ...v, budgetBasisFlightHotelDKK: Number(e.target.value) }))}
            className="mt-1 w-full border border-border rounded-lg px-3 py-2 bg-background"
          />
          <div className="text-xs text-muted-foreground mt-1">
            Basis = bagage/transfer/måltider/afgifter kan være ukendte.
          </div>
        </div>

        <div className="travel-form-wide travel-form-submit md:col-span-2 flex items-center gap-3 flex-wrap">
          <button
            type="submit"
            disabled={!hasTravelType || isSearching}
            className={`px-5 py-2 rounded-lg ${
              hasTravelType && !isSearching
                ? "bg-foreground text-background hover:opacity-90"
                : "border border-border bg-muted text-muted-foreground cursor-not-allowed"
            }`}
          >
            {isSearching ? "Søger …" : "Søg tilbud"}
          </button>
          <div className="text-xs text-muted-foreground">
            Valgte datoer: {formatDateShortDa(values.departureDate)} → {formatDateShortDa(values.returnDate)} {values.dateMode === "flex" ? ` (flex ${values.flexDays} dage)` : ""}
          </div>
        </div>
      </form>
    </div>
    </>
  );
}
