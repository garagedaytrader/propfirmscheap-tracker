export const SUGGESTED_FIRMS = [
  "Take Profit Trader",
  "BluSky Trading",
  "TradeDay",
  "Top One Futures",
  "Traders Launch",
  "STRIX Options",
  "Vest Markets",
  "MyFundedPerps",
  "Trade The Pool",
  "Topstep",
  "Apex Trader Funding",
  "MyFundedFutures",
] as const;

export const EXPENSE_CATEGORIES = [
  "Eval Fee",
  "Reset Fee",
  "Activation Fee",
  "Subscription / Data",
  "Other",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type EntryKind = "expense" | "withdrawal";

export function normalizeFirmName(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}
