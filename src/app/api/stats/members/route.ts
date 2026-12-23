import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await sql<{ n: string | number }>("select count(*) as n from users");
  return Response.json(
    {
      totalMembers: Number(rows[0]?.n ?? 0),
      checkedAt: new Date().toISOString(),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
