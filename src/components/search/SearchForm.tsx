
"use client";

import { HotelCitySelect } from "./SunsetPrices";
import LocalPrices from "./LocalPrices";
import GooglePricePilot from "./GooglePricePilot";
import React, { useEffect, useState } from "react";
import { TravelType } from "@/lib/types";
import { defaultFormValues } from "@/components/search/defaults";
import { WishesPanel } from "@/components/search/WishesPanel";
import { TravelTypeChips } from "@/components/search/TravelTypeChips";
import BestPeriods from "@/components/proposal/BestPeriods";
import { formatDateShortDa } from "@/lib/format";
import { SearchFormValues } from "@/components/search/defaults";
import { travelSearchInputSchema } from "@/lib/validation";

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
  const departGood = THAILAND_GOOD_MONTHS.has(departMonth);
  const returnGood = THAILAND_GOOD_MONTHS.has(returnMonth);
  return !departGood && !returnGood;
}

export default function SearchForm({
  initial,
  onSubmit,
  onDraftChange,
  isSearching = false,
  apishPilotEnabled = false,
  destinationChoice,
}: {
  initial?: Partial<SearchFormValues>;
  isSearching?: boolean;
  apishPilotEnabled?: boolean;
  destinationChoice?: { name: string; id: string | undefined };
  onSubmit: (values: SearchFormValues) => void;
  onDraftChange?: (values: SearchFormValues) => void;
}) {
  const [values, setValues] = useState<SearchFormValues>({
    ...defaultFormValues,
    ...initial,
    wishes: {
      ...defaultFormValues.wishes,
      ...(initial?.wishes ?? {}),
    },
  });

  const [attempted, setAttempted] = useState(false);
  useEffect(() => { onDraftChange?.(values); }, [onDraftChange, values]);
  useEffect(() => { if (destinationChoice) setValues(v => ({ ...v, destinationQuery: destinationChoice.name, destinationId: destinationChoice.id })); }, [destinationChoice]);
  const lang = values.lang;
  const validation = travelSearchInputSchema.safeParse(values);
  const issue = attempted && !validation.success ? validation.error.issues[0] : undefined;
  const invalid = (field: string) => issue?.path[0] === field;

  const hasTravelType = values.travelTypes && values.travelTypes.length > 0;
  const isFlex = values.dateMode === "flex";

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!hasTravelType || isSearching) return;
    setAttempted(true);
    if (!validation.success) {
      if (["fromAirportCode", "travelersAdults", "rooms"].includes(String(validation.error.issues[0]?.path[0]))) e.currentTarget.querySelector("details.travel-advanced")?.setAttribute("open", "");
      return;
    }
    onSubmit(values);
  };

  return (
    <form className="travel-search" onSubmit={handleSubmit} noValidate aria-label="Søg efter fly og hotel">
      {/* Primær række: destination + submit */}
      <div className="travel-search-primary">
        <div className="travel-destination">
          <label htmlFor="destination" className="text-sm font-medium">Destination (by/land)</label>
          <input
            id="destination"
            aria-describedby="destination-help"
            value={values.destinationQuery}
            onChange={(e) => setValues((v) => ({ ...v, destinationQuery: e.target.value, destinationId: undefined }))}
            className="mt-1 w-full border border-border rounded-lg px-3 py-2 bg-background"
            placeholder="fx Gran Canaria"
          />
          <button type="button" className="travel-anywhere" onClick={() => setValues(v => ({ ...v, destinationQuery: "", destinationId: undefined }))}>Alle destinationer</button>
        </div>
        <button type="submit" disabled={!hasTravelType || isSearching} className="travel-submit">
          {isSearching ? "Søger …" : "Søg rejser"} <span aria-hidden="true">→</span>
        </button>
      </div>

      {/* Tydelig valg: faste vs fleksible — kun én ting ad gangen */}
      <div className="date-mode-block">
        <span className="date-mode-label" id="date-mode-label">Søg efter</span>
        <div className="date-mode-toggle" role="group" aria-labelledby="date-mode-label">
          <button
            type="button"
            aria-pressed={!isFlex}
            className={!isFlex ? "date-mode-btn active" : "date-mode-btn"}
            onClick={() => setValues((v) => ({ ...v, dateMode: "fixed", flexDays: 0 }))}
          >
            Faste datoer
          </button>
          <button
            type="button"
            aria-pressed={isFlex}
            className={isFlex ? "date-mode-btn active" : "date-mode-btn"}
            onClick={() => setValues((v) => ({ ...v, dateMode: "flex", flexDays: v.flexDays ?? 3 }))}
          >
            Fleksibel søgning
          </button>
        </div>
      </div>

      {/* Datoer + budget. I flex-tilstand vises også ±dage. */}
      <div className="travel-search-grid">
        <div className="travel-form-date-field">
          <label htmlFor="departure" className="text-sm font-medium">Afrejsedato</label>
          <input
            id="departure"
            aria-invalid={invalid("departureDate")}
            aria-describedby={invalid("departureDate") ? "search-input-error" : undefined}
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
            aria-invalid={invalid("returnDate")}
            aria-describedby={invalid("returnDate") ? "search-input-error" : undefined}
            type="date"
            value={values.returnDate}
            onChange={(e) => setValues((v) => ({ ...v, returnDate: e.target.value }))}
            className="mt-1 w-full border border-border rounded-lg px-3 py-2 bg-background"
          />
        </div>

        {isFlex && (
          <div className="travel-form-date-field">
            <label htmlFor="flex-days" className="text-sm font-medium">Antal fleksible dage</label>
            <input
              id="flex-days"
              aria-invalid={invalid("flexDays")}
              aria-describedby={invalid("flexDays") ? "search-input-error" : undefined}
              type="number"
              min={0}
              max={30}
              aria-label="Antal fleksible dage"
              value={values.flexDays ?? 3}
              onChange={(e) => setValues((v) => ({ ...v, flexDays: Number(e.target.value) }))}
              className="mt-1 w-full border border-border rounded-lg px-3 py-2 bg-background"
            />
          </div>
        )}

        <div className="travel-form-budget">
          <label htmlFor="search-budget" className="text-sm font-medium">Samlet budget (kr.)</label>
          <input
            id="search-budget"
            type="number"
            min={0}
            value={values.budgetBasisFlightHotelDKK}
            onChange={(e) => setValues((v) => ({ ...v, budgetBasisFlightHotelDKK: Number(e.target.value) }))}
            className="mt-1 w-full border border-border rounded-lg px-3 py-2 bg-background"
            aria-invalid={invalid("budgetBasisFlightHotelDKK")}
            aria-describedby={invalid("budgetBasisFlightHotelDKK") ? "budget-help search-input-error" : "budget-help"}
          />
        </div>
      </div>

      {issue && <p role="alert" id="search-input-error" className="travel-alert mt-2">{issue.message}</p>}

      {/* Fleksibel: vis anbefalede billigste perioder */}
      {isFlex && values.destinationQuery && (
        <BestPeriods
          destinationId={values.destinationId ?? undefined}
          departureDate={values.departureDate}
          returnDate={values.returnDate}
          flexDays={values.flexDays ?? 3}
        />
      )}

      {THAILAND_HINT(values) && (
        <div className="travel-season-hint">
          <strong>💡 Godt valg af periode for Thailand:</strong> Tørsæsonen er november–marts med solrigt vejr og lavere risiko for regn. Vælg datoer i dette vindue for det bedste strandvejr.
        </div>
      )}

      <p className="travel-search-help" id="destination-help">
        {isFlex
          ? `Tester ±${values.flexDays ?? 3} dage omkring dine datoer.`
          : "Søger kun de præcist valgte datoer."}
        {" "}Søg uden destinationsfilter ved at lade feltet stå tomt.
      </p>

      {/* Avancerede valg: uden dato-mode (flyttet til toppen) */}
      <details className="travel-advanced">
        <summary><span>Flere søgevalg</span> <small className="travel-summary-values"> · {values.fromAirportCode || "Ingen lufthavn"} · {values.travelersAdults} voksne · {values.rooms} {values.rooms === 1 ? "værelse" : "værelser"}</small></summary>
        <div className="travel-options">
          <div>
            <label htmlFor="origin" className="text-sm font-medium">Afrejselufthavn (kode)</label>
            <input
              id="origin"
              aria-invalid={invalid("fromAirportCode")}
              aria-describedby={invalid("fromAirportCode") ? "search-input-error" : undefined}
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
              aria-pressed={lang === "da"}
              onClick={() => { setValues((v) => ({ ...v, lang: "da" })); }}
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
              aria-pressed={lang === "en"}
              onClick={() => { setValues((v) => ({ ...v, lang: "en" })); }}
              className={
                lang === "en"
                  ? "px-3 py-1 rounded-lg text-xs border border-border bg-foreground text-background"
                  : "px-3 py-1 rounded-lg text-xs border border-border bg-background text-foreground"
              }
            >
              English
            </button>
          </div>

          <div>
            <label htmlFor="adults" className="text-sm font-medium">Antal voksne</label>
            <input
              id="adults"
              aria-invalid={invalid("travelersAdults")}
              aria-describedby={invalid("travelersAdults") ? "search-input-error" : undefined}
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
              aria-invalid={invalid("rooms")}
              aria-describedby={invalid("rooms") ? "search-input-error" : undefined}
              type="number"
              min={1}
              max={9}
              value={values.rooms}
              onChange={(e) => setValues((v) => ({ ...v, rooms: Number(e.target.value) }))}
              className="mt-1 w-full border border-border rounded-lg px-3 py-2 bg-background"
            />
          </div>

          <div className="travel-form-wide travel-form-types md:col-span-2" role="group" aria-labelledby="travel-type-label">
            <span id="travel-type-label" className="text-sm font-medium">Rejsetype</span>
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
              <div className="text-xs text-destructive mt-1">Vælg mindst én rejsetype.</div>
            )}
          </div>

          <div className="travel-form-wide travel-form-wishes md:col-span-2" role="group" aria-labelledby="travel-wishes-label">
            <span id="travel-wishes-label" className="text-sm font-medium">Ønsker</span>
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
        {isFlex && ` Fleksible datoer: ${formatDateShortDa(values.departureDate)} – ${formatDateShortDa(values.returnDate)} (±${values.flexDays} dage).`}
      </p>

      {process.env.NODE_ENV === "development" && (
        <>
          <HotelCitySelect
            query={values.destinationQuery}
            onSelect={(destinationQuery) =>
              setValues((v) => ({ ...v, destinationQuery, destinationId: undefined }))
            }
          />
          <LocalPrices key={JSON.stringify(values)} values={values} />
        </>
      )}
      {apishPilotEnabled && <GooglePricePilot values={values} />}
    </form>
  );
}
