import { newId } from "./auth";
import { sql, withTransaction } from "./db";
import { parseAmount, parseCategory, parseDate, parseFirmName, parseKind, parseLumpSum, parseNote } from "./validate";

const MAX_ENTRIES = 5000;

export type EntryInput = {
  firmName: string;
  kind: "expense" | "withdrawal";
  category: string | null;
  amountCents: number;
  occurredOn: string;
  note: string | null;
  isLumpSum: boolean;
};

export function parseEntryBody(body: Record<string, unknown>): EntryInput | { error: string } {
  const firmName = parseFirmName(body.firmName);
  const kind = parseKind(body.kind);
  const isLumpSum = parseLumpSum(body.isLumpSum);
  const category = kind ? parseCategory(kind, body.category, isLumpSum) : undefined;
  const amountCents = parseAmount(body.amount);
  const occurredOn = parseDate(body.occurredOn);
  const note = parseNote(body.note);

  if (!firmName) return { error: "Enter a firm name, including a custom firm if yours is not listed." };
  if (!kind) return { error: "Choose Expense or Withdrawal." };
  if (category === undefined) return { error: "Choose an expense category." };
  if (amountCents == null) return { error: "Enter an amount greater than zero." };
  if (!occurredOn) return { error: "Enter a valid date." };
  if (note === undefined) return { error: "Note must be 500 characters or fewer." };

  return { firmName, kind, category, amountCents, occurredOn, note, isLumpSum };
}

export async function upsertFirm(userId: string, firmName: string): Promise<{ id: string; name: string }> {
  const existing = await sql<{ id: string; name: string }>(
    "select id, name from firms where user_id = $1 and lower(name) = lower($2) limit 1",
    [userId, firmName],
  );
  if (existing[0]) return existing[0];
  const firm = { id: newId(), name: firmName };
  try {
    await sql("insert into firms (id, user_id, name) values ($1, $2, $3)", [firm.id, userId, firm.name]);
    return firm;
  } catch {
    const raced = await sql<{ id: string; name: string }>(
      "select id, name from firms where user_id = $1 and lower(name) = lower($2) limit 1",
      [userId, firmName],
    );
    if (raced[0]) return raced[0];
    throw new Error("Could not save firm");
  }
}

export async function createEntry(userId: string, input: EntryInput) {
  const count = await sql<{ n: string | number }>("select count(*) as n from entries where user_id = $1", [userId]);
  if (Number(count[0]?.n ?? 0) >= MAX_ENTRIES) {
    return { error: "Entry limit reached.", status: 400 as const };
  }

  return withTransaction(async (query) => {
    const existing = await query<{ id: string; name: string }>(
      "select id, name from firms where user_id = $1 and lower(name) = lower($2) limit 1",
      [userId, input.firmName],
    );
    let firm = existing[0];
    if (!firm) {
      firm = { id: newId(), name: input.firmName };
      await query("insert into firms (id, user_id, name) values ($1, $2, $3)", [firm.id, userId, firm.name]);
    }
    const id = newId();
    await query(
      `insert into entries (id, user_id, firm_id, kind, category, amount_cents, occurred_on, note, is_lump_sum)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [id, userId, firm.id, input.kind, input.category, input.amountCents, input.occurredOn, input.note, input.isLumpSum],
    );
    return {
      entry: {
        id,
        firmId: firm.id,
        firmName: firm.name,
        kind: input.kind,
        category: input.category,
        amountCents: input.amountCents,
        occurredOn: input.occurredOn,
        note: input.note,
        isLumpSum: input.isLumpSum,
      },
    };
  });
}
