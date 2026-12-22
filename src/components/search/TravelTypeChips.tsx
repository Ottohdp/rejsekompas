import { travelTypeOptions } from "@/components/search/defaults";

export function TravelTypeChips({
  value,
  onChange,
}: {
  value: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {travelTypeOptions.map((t) => {
        const active = value.includes(t);
        return (
          <button
            key={t}
            type="button"
            aria-pressed={active}
            className={
              active
                ? "px-3 py-1 rounded-full text-xs border border-border bg-foreground text-background"
                : "px-3 py-1 rounded-full text-xs border border-border bg-card text-foreground"
            }
            onClick={() => {
              const next = active ? value.filter((x) => x !== t) : [...value, t];
              // keep within schema constraints
              onChange(next.slice(0, 5));
            }}
          >
            {t}
          </button>
        );
      })}
    </div>
  );
}
