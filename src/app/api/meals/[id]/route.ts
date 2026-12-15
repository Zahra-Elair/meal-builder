import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { assertSameOrigin, handler, readJson, requireUserId } from "@/server/http";
import { deleteMeal, getMeal, updateMeal } from "@/server/repo";
import * as parse from "@/server/parse";

export const GET = handler(async (_request: Request, ctx: RouteContext<"/api/meals/[id]">) => {
  const userId = await requireUserId();
  const { id } = await ctx.params;
  return NextResponse.json({ meal: getMeal(getDb(), userId, id) });
});

export const PUT = handler(async (request: Request, ctx: RouteContext<"/api/meals/[id]">) => {
  const userId = await requireUserId();
  const { id } = await ctx.params;
  return NextResponse.json({ meal: updateMeal(getDb(), userId, id, parse.meal(await readJson(request))) });
});

export const DELETE = handler(async (request: Request, ctx: RouteContext<"/api/meals/[id]">) => {
  assertSameOrigin(request);
  const userId = await requireUserId();
  const { id } = await ctx.params;
  deleteMeal(getDb(), userId, id);
  return NextResponse.json({ ok: true });
});
