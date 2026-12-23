import { getRequestUser } from "@/lib/auth";
import { jsonError } from "@/lib/http";
import { centsToDollars } from "@/lib/money";
import { loadTracker, parseRange } from "@/lib/summary";

export const runtime = "nodejs";

function csvEscape(value: string | number | boolean | null): string {
  const text = value == null ? "" : String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function toCsv(rows: (string | number | boolean | null)[][]): string {
  return rows.map((row) => row.map(csvEscape).join(",")).join("\n") + "\n";
}

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in required.", 401);
  const url = new URL(request.url);
  const range = parseRange(url.searchParams);
  if ("error" in range) return jsonError(range.error, 400);
  const kind = url.searchParams.get("kind") === "ledger" ? "ledger" : "summary";
  const tracker = await loadTracker(user.id, range);
  const stamp = new Date().toISOString().slice(0, 10);

  const csv =
    kind === "ledger"
      ? toCsv([
          ["Date", "Firm", "Type", "Category", "Amount", "Lump Sum", "Note"],
          ...tracker.entries.map((entry) => [
            entry.occurredOn,
            entry.firmName,
            entry.kind === "expense" ? "Expense" : "Withdrawal",
            entry.category,
            centsToDollars(entry.amountCents).toFixed(2),
            entry.isLumpSum ? "Yes" : "No",
            entry.note,
          ]),
        ])
      : toCsv([
          ["Firm", "Total Expenses", "Total Withdrawals", "Net P&L", "ROI %", "Entries"],
          ...tracker.firms.map((firm) => [
            firm.firmName,
            centsToDollars(firm.expensesCents).toFixed(2),
            centsToDollars(firm.withdrawalsCents).toFixed(2),
            centsToDollars(firm.netCents).toFixed(2),
            firm.roiValue == null ? "" : firm.roiValue.toFixed(1),
            firm.entryCount,
          ]),
          [
            "TOTAL",
            centsToDollars(tracker.totals.expensesCents).toFixed(2),
            centsToDollars(tracker.totals.withdrawalsCents).toFixed(2),
            centsToDollars(tracker.totals.netCents).toFixed(2),
            tracker.totals.roiValue == null ? "" : tracker.totals.roiValue.toFixed(1),
            tracker.totals.entryCount,
          ],
        ]);

  const filename = kind === "ledger" ? `propfirmscheap-ledger-${stamp}.csv` : `propfirmscheap-net-sheet-${stamp}.csv`;
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "private, no-store",
    },
  });
}
