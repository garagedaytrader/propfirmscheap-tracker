import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatMoney } from "./money";
import type { TrackerSummary } from "./summary";

type PdfUser = { email: string; displayName: string | null };

function rangeLabel(summary: TrackerSummary): string {
  if (!summary.range.from && !summary.range.to) return "All Time";
  return `${summary.range.from ?? "Start"} to ${summary.range.to ?? "Today"}`;
}

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const response = await fetch("/pfc-logo.png");
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function lastTableY(doc: jsPDF, fallback: number): number {
  return (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? fallback;
}

const FOOTER_DISCLAIMER =
  "All figures are based solely on user-submitted data. PropFirmsCheap.com makes no representation or warranty as to accuracy or completeness, is not responsible for any errors or omissions, and this sheet is for personal record-keeping only (not tax, legal, or financial advice).";
const TABLE_BOTTOM_MARGIN = 72;

function drawFooter(doc: jsPDF) {
  const pageCount = doc.getNumberOfPages();
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(120, 130, 126);
    const disclaimerLines = doc.splitTextToSize(FOOTER_DISCLAIMER, width - 80);
    doc.text(disclaimerLines, 40, height - 46);
    doc.setFontSize(8);
    doc.text("PropFirmsCheap.com  ·  Free member tracker", 40, height - 20);
    doc.text(`Page ${i} of ${pageCount}`, width - 40, height - 20, { align: "right" });
  }
}

export async function buildNetSheetPdf(summary: TrackerSummary, user: PdfUser, logoDataUrl?: string | null) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const width = doc.internal.pageSize.getWidth();
  const logo = logoDataUrl === undefined ? await loadLogoDataUrl() : logoDataUrl;

  doc.setFillColor(6, 8, 10);
  doc.rect(0, 0, width, 92, "F");
  if (logo) {
    doc.addImage(logo, "PNG", 40, 26, 36, 36);
  }

  doc.setTextColor(242, 246, 244);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("PropFirmsCheap.com", 86, 42);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(147, 162, 155);
  doc.text("Member Prop Firm Expense vs. Withdrawal Net Sheet", 86, 60);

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
    margin: { left: 40, right: 40, bottom: TABLE_BOTTOM_MARGIN },
  });

  const afterKpis = lastTableY(doc, 280);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(20, 24, 22);
  doc.text("Per-Firm Net Sheet", 40, afterKpis + 28);

  autoTable(doc, {
    startY: afterKpis + 38,
    head: [["Firm", "Expenses", "Withdrawals", "Net P&L", "ROI %", "Entries"]],
    body:
      summary.firms.length === 0
        ? [["No firms in this date range.", "", "", "", "", ""]]
        : [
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
    showHead: "everyPage",
    headStyles: { fillColor: [14, 19, 22], textColor: [31, 255, 138] },
    styles: { fontSize: 9, cellPadding: 6 },
    margin: { left: 40, right: 40, bottom: TABLE_BOTTOM_MARGIN },
  });

  doc.addPage();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(20, 24, 22);
  doc.text("Itemized Ledger", 40, 48);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(80, 90, 86);
  doc.text(`Date range: ${rangeLabel(summary)}`, 40, 66);
  doc.text(`${summary.entries.length} ${summary.entries.length === 1 ? "entry" : "entries"}`, 40, 80);

  autoTable(doc, {
    startY: 96,
    head: [["Date", "Firm", "Type", "Category", "Note", "Amount"]],
    body:
      summary.entries.length === 0
        ? [["—", "No entries in this date range.", "", "", "", ""]]
        : summary.entries.map((entry) => [
            entry.occurredOn,
            entry.firmName,
            `${entry.kind === "expense" ? "Expense" : "Withdrawal"}${entry.isLumpSum ? " · lump sum" : ""}`,
            entry.category || "—",
            entry.note || "—",
            formatMoney(entry.amountCents),
          ]),
    theme: "striped",
    showHead: "everyPage",
    headStyles: { fillColor: [14, 19, 22], textColor: [31, 255, 138] },
    styles: { fontSize: 8, cellPadding: 5, overflow: "linebreak" },
    columnStyles: {
      0: { cellWidth: 62 },
      1: { cellWidth: 100 },
      2: { cellWidth: 78 },
      3: { cellWidth: 78 },
      4: { cellWidth: 140 },
      5: { cellWidth: 74, halign: "right" },
    },
    margin: { left: 40, right: 40, top: 40, bottom: TABLE_BOTTOM_MARGIN },
  });

  drawFooter(doc);
  return doc;
}

export async function downloadNetSheetPdf(summary: TrackerSummary, user: PdfUser) {
  const doc = await buildNetSheetPdf(summary, user);
  doc.save(`propfirmscheap-net-sheet-${new Date().toISOString().slice(0, 10)}.pdf`);
}
