import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { handler, requireUserId } from "@/server/http";
import { dailyTotals } from "@/server/repo";
import * as v from "@/server/validate";

/** Daily totals between ?from and ?to (inclusive). */
export const GET = handler(async (request: Request) => {
  const userId = await requireUserId();
  const params = new URL(request.url).searchParams;
  const from = v.date(params.get("from"), "from");
  const to = v.date(params.get("to"), "to");
  return NextResponse.json({ days: dailyTotals(getDb(), userId, from, to) });
});
