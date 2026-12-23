export function csvEscape(value: string | number | boolean | null): string {
  let text = value == null ? "" : String(value);
  // Neutralize spreadsheet formula injection while keeping the original text readable.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(rows: (string | number | boolean | null)[][]): string {
  return rows.map((row) => row.map(csvEscape).join(",")).join("\n") + "\n";
}
