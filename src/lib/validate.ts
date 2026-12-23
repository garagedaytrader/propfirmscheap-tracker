import { EXPENSE_CATEGORIES, normalizeFirmName, type EntryKind } from "./firms";
import { dollarsToCents } from "./money";
import { isIsoDate } from "./http";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length < 5 || email.length > 254 || !EMAIL_RE.test(email)) return null;
  return email;
}

export function parsePassword(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (value.length < 8 || value.length > 128) return null;
  return value;
}

export function parseDisplayName(value: unknown): string | null | undefined {
  if (value == null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const name = value.replace(/\s+/g, " ").trim();
  if (name.length === 0) return null;
  if (name.length > 60) return undefined;
  return name;
}

export function parseFirmName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = normalizeFirmName(value);
  if (name.length < 1 || name.length > 80) return null;
  return name;
}

export function parseKind(value: unknown): EntryKind | null {
  return value === "expense" || value === "withdrawal" ? value : null;
}

export function parseCategory(kind: EntryKind, value: unknown, lumpSum: boolean): string | null | undefined {
  if (kind === "withdrawal") return null;
  if ((value == null || value === "") && lumpSum) return "Other";
  if (typeof value !== "string") return undefined;
  return (EXPENSE_CATEGORIES as readonly string[]).includes(value) ? value : undefined;
}

export function parseNote(value: unknown): string | null | undefined {
  if (value == null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const note = value.trim();
  if (note.length > 500) return undefined;
  return note.length === 0 ? null : note;
}

export function parseAmount(value: unknown): number | null {
  return dollarsToCents(value);
}

export function parseDate(value: unknown): string | null {
  if (typeof value !== "string" || !isIsoDate(value)) return null;
  return value;
}

export function parseLumpSum(value: unknown): boolean {
  return value === true || value === "true" || value === 1 || value === "1";
}
