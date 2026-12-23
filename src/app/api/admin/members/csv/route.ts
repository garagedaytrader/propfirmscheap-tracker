import { getRequestUser, isOwnerEmail } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { sql } from "@/lib/db";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";

function asIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  const text = String(value ?? "");
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? text : date.toISOString();
}

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in required.", 401);
  if (!isOwnerEmail(user.email)) return jsonError("Forbidden", 403);

  const members = await sql<{
    email: string;
    display_name: string | null;
    created_at: string | Date;
  }>("select email, display_name, created_at from users order by created_at desc");

  const csv = toCsv([
    ["email", "display_name", "signed_up_at"],
    ...members.map((member) => [member.email, member.display_name, asIso(member.created_at)]),
  ]);

  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="propfirmscheap-members.csv"',
      "cache-control": "private, no-store",
    },
  });
}
