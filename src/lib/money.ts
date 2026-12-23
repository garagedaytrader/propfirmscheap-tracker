export function dollarsToCents(value: unknown): number | null {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value <= 0 || value > 10_000_000) return null;
    return Math.round(value * 100);
  }
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const amount = Number(cleaned);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) return null;
  return Math.round(amount * 100);
}

export function centsToDollars(cents: number): number {
  return cents / 100;
}

export function formatMoney(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

export function formatRoi(expensesCents: number, netCents: number): string {
  if (expensesCents <= 0) return "—";
  return `${((netCents / expensesCents) * 100).toFixed(1)}%`;
}

export function roiValue(expensesCents: number, netCents: number): number | null {
  if (expensesCents <= 0) return null;
  return (netCents / expensesCents) * 100;
}
