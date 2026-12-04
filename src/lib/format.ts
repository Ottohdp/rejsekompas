export function formatDKK(n: number) {
  return new Intl.NumberFormat("da-DK", { style: "currency", currency: "DKK" }).format(n);
}

export function formatDateShortDa(iso: string) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("da-DK", { day: "2-digit", month: "2-digit" });
}
