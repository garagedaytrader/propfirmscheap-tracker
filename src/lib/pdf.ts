import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatMoney } from "./money";
import type { TrackerSummary } from "./summary";

type PdfUser = { email: string; displayName: string | null };

function rangeLabel(summary: TrackerSummary): string {
  if (!summary.range.from && !summary.range.to) return "All Time";
  return `${summary.range.from ?? "Start"} to ${summary.range.to ?? "Today"}`;
}

export function downloadNetSheetPdf(summary: TrackerSummary, user: PdfUser) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const width = doc.internal.pageSize.getWidth();

  doc.setFillColor(6, 8, 10);
  doc.rect(0, 0, width, 92, "F");
  doc.setFillColor(31, 255, 138);
  doc.roundedRect(40, 28, 28, 28, 6, 6, "F");
  doc.setTextColor(3, 21, 11);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("%", 49, 47);

  doc.setTextColor(242, 246, 244);
  doc.setFontSize(16);
  doc.text("PropFirmsCheap.com", 78, 42);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(147, 162, 155);
  doc.text("Member Prop Firm Expense vs. Withdrawal Net Sheet", 78, 60);

  doc.setTextColor(20, 24, 22);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(user.displayName || user.email, 40, 122);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(80, 90, 86);
  doc.text(user.email, 40, 138);
  doc.text(`Date range: ${rangeLabel(summary)}`, 40, 154);
  doc.text(`Generated: ${new Date().toLocaleString("en-US")}`, 40, 170);

  const kpis = [
    ["Total Withdrawals", formatMoney(summary.totals.withdrawalsCents)],
    ["Total Expenses", formatMoney(summary.totals.expensesCents)],
    ["Overall Net P&L", formatMoney(summary.totals.netCents)],
    ["Overall ROI", summary.totals.roi],
    ["Profitable Firms", `${summary.totals.profitableFirms} / ${summary.totals.firmCount}`],
  ];

  autoTable(doc, {
    startY: 188,
    head: [["KPI", "Value"]],
    body: kpis,
    theme: "grid",
    headStyles: { fillColor: [14, 19, 22], textColor: [31, 255, 138] },
    styles: { fontSize: 10, cellPadding: 6 },
    margin: { left: 40, right: 40 },
  });

  const afterKpis = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 280;

  autoTable(doc, {
    startY: afterKpis + 22,
    head: [["Firm", "Expenses", "Withdrawals", "Net P&L", "ROI %", "Entries"]],
    body: [
      ...summary.firms.map((firm) => [
        firm.firmName,
        formatMoney(firm.expensesCents),
        formatMoney(firm.withdrawalsCents),
        formatMoney(firm.netCents),
        firm.roi,
        String(firm.entryCount),
      ]),
      [
        "TOTAL",
        formatMoney(summary.totals.expensesCents),
        formatMoney(summary.totals.withdrawalsCents),
        formatMoney(summary.totals.netCents),
        summary.totals.roi,
        String(summary.totals.entryCount),
      ],
    ],
    theme: "striped",
    headStyles: { fillColor: [14, 19, 22], textColor: [31, 255, 138] },
    styles: { fontSize: 9, cellPadding: 6 },
    margin: { left: 40, right: 40 },
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setFontSize(9);
    doc.setTextColor(120, 130, 126);
    doc.text("PropFirmsCheap.com  ·  Free member tracker  ·  For personal record-keeping", 40, doc.internal.pageSize.getHeight() - 24);
  }

  doc.save(`propfirmscheap-net-sheet-${new Date().toISOString().slice(0, 10)}.pdf`);
}
