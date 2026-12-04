import React from "react";

function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <label className="flex items-start gap-3 cursor-pointer select-none">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1"
      />
      <span>
        <div className="text-sm font-medium">{label}</div>
        {description ? (
          <div className="text-xs text-muted-foreground mt-0.5">{description}</div>
        ) : null}
      </span>
    </label>
  );
}

export function WishesPanel({
  wishes,
  onChange,
}: {
  wishes: { pool: boolean; nearBeach: boolean; directFlight: boolean };
  onChange: (next: typeof wishes) => void;
}) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <Toggle
        checked={!!wishes.pool}
        onChange={(v) => onChange({ ...wishes, pool: v })}
        label="Pool"
        description="Prioritér hoteller med pool"
      />
      <Toggle
        checked={!!wishes.nearBeach}
        onChange={(v) => onChange({ ...wishes, nearBeach: v })}
        label="Nær stranden"
        description="Prioritér korte afstande"
      />
      <Toggle
        checked={!!wishes.directFlight}
        onChange={(v) => onChange({ ...wishes, directFlight: v })}
        label="Direkte fly"
        description="Prioritér direkte forbindelser"
      />
    </div>
  );
}
