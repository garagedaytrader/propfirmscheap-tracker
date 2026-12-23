import { sql } from "./db";
import { formatRoi, roiValue } from "./money";

export type DateRange = {
  from: string | null;
  to: string | null;
};

export type FirmSummary = {
  firmId: string;
  firmName: string;
  expensesCents: number;
  withdrawalsCents: number;
  netCents: number;
  roi: string;
  roiValue: number | null;
  entryCount: number;
};

export type LedgerEntry = {
  id: string;
  firmId: string;
  firmName: string;
  kind: "expense" | "withdrawal";
  category: string | null;
  amountCents: number;
  occurredOn: string;
  note: string | null;
  isLumpSum: boolean;
};

export type TrackerSummary = {
  range: DateRange;
  totals: {
    expensesCents: number;
    withdrawalsCents: number;
    netCents: number;
    roi: string;
    roiValue: number | null;
    profitableFirms: number;
    firmCount: number;
    entryCount: number;
  };
  firms: FirmSummary[];
  entries: LedgerEntry[];
  userFirms: { id: string; name: string }[];
};

function asDate(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

export async function loadTracker(userId: string, range: DateRange): Promise<TrackerSummary> {
  const params: unknown[] = [userId];
  const filters = ["e.user_id = $1"];
  if (range.from) {
    params.push(range.from);
    filters.push(`e.occurred_on >= $${params.length}`);
  }
  if (range.to) {
    params.push(range.to);
    filters.push(`e.occurred_on <= $${params.length}`);
  }
  const where = filters.join(" and ");

  const [firmRows, entryRows, userFirms] = await Promise.all([
    sql<{
      firm_id: string;
      firm_name: string;
      expenses_cents: string | number;
      withdrawals_cents: string | number;
      entry_count: string | number;
    }>(
      `select f.id as firm_id,
              f.name as firm_name,
              coalesce(sum(case when e.kind = 'expense' then e.amount_cents else 0 end), 0) as expenses_cents,
              coalesce(sum(case when e.kind = 'withdrawal' then e.amount_cents else 0 end), 0) as withdrawals_cents,
              count(e.id) as entry_count
       from entries e
       join firms f on f.id = e.firm_id
       where ${where}
       group by f.id, f.name
       order by f.name asc`,
      params,
    ),
    sql<{
      id: string;
      firm_id: string;
      firm_name: string;
      kind: "expense" | "withdrawal";
      category: string | null;
      amount_cents: number;
      occurred_on: string | Date;
      note: string | null;
      is_lump_sum: boolean;
    }>(
      `select e.id, e.firm_id, f.name as firm_name, e.kind, e.category, e.amount_cents,
              e.occurred_on, e.note, e.is_lump_sum
       from entries e
       join firms f on f.id = e.firm_id
       where ${where}
       order by e.occurred_on desc, e.created_at desc`,
      params,
    ),
    sql<{ id: string; name: string }>(
      "select id, name from firms where user_id = $1 order by lower(name) asc",
      [userId],
    ),
  ]);

  const firms: FirmSummary[] = firmRows.map((row) => {
    const expensesCents = Number(row.expenses_cents);
    const withdrawalsCents = Number(row.withdrawals_cents);
    const netCents = withdrawalsCents - expensesCents;
    return {
      firmId: row.firm_id,
      firmName: row.firm_name,
      expensesCents,
      withdrawalsCents,
      netCents,
      roi: formatRoi(expensesCents, netCents),
      roiValue: roiValue(expensesCents, netCents),
      entryCount: Number(row.entry_count),
    };
  });

  const expensesCents = firms.reduce((sum, firm) => sum + firm.expensesCents, 0);
  const withdrawalsCents = firms.reduce((sum, firm) => sum + firm.withdrawalsCents, 0);
  const netCents = withdrawalsCents - expensesCents;
  const profitableFirms = firms.filter((firm) => firm.netCents > 0).length;

  return {
    range,
    totals: {
      expensesCents,
      withdrawalsCents,
      netCents,
      roi: formatRoi(expensesCents, netCents),
      roiValue: roiValue(expensesCents, netCents),
      profitableFirms,
      firmCount: firms.length,
      entryCount: entryRows.length,
    },
    firms,
    entries: entryRows.map((row) => ({
      id: row.id,
      firmId: row.firm_id,
      firmName: row.firm_name,
      kind: row.kind,
      category: row.category,
      amountCents: Number(row.amount_cents),
      occurredOn: asDate(row.occurred_on),
      note: row.note,
      isLumpSum: Boolean(row.is_lump_sum),
    })),
    userFirms,
  };
}

export function parseRange(searchParams: URLSearchParams): DateRange | { error: string } {
  const preset = searchParams.get("range") ?? "all";
  const today = new Date();
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  if (preset === "all") return { from: null, to: null };
  if (preset === "ytd") {
    return { from: `${today.getUTCFullYear()}-01-01`, to: iso(today) };
  }
  if (preset === "month") {
    const from = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}-01`;
    return { from, to: iso(today) };
  }
  if (preset === "custom") {
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    if (!from || !to) return { error: "Custom range needs a start and end date." };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      return { error: "Dates must use YYYY-MM-DD." };
    }
    if (from > to) return { error: "Start date must be on or before the end date." };
    return { from, to };
  }
  return { error: "Unknown date range." };
}
