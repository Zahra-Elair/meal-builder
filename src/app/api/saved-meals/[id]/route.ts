import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { assertSameOrigin, handler, readJson, requireUserId } from "@/server/http";
import { deleteSavedMeal, getSavedMeal, updateSavedMeal } from "@/server/repo";
import * as parse from "@/server/parse";

export const GET = handler(async (_request: Request, ctx: RouteContext<"/api/saved-meals/[id]">) => {
  const userId = await requireUserId();
  const { id } = await ctx.params;
  return NextResponse.json({ savedMeal: getSavedMeal(getDb(), userId, id) });
});

export const PUT = handler(async (request: Request, ctx: RouteContext<"/api/saved-meals/[id]">) => {
  const userId = await requireUserId();
  const { id } = await ctx.params;
  return NextResponse.json({ savedMeal: updateSavedMeal(getDb(), userId, id, parse.savedMeal(await readJson(request))) });
});

export const DELETE = handler(async (request: Request, ctx: RouteContext<"/api/saved-meals/[id]">) => {
  assertSameOrigin(request);
  const userId = await requireUserId();
  const { id } = await ctx.params;
  deleteSavedMeal(getDb(), userId, id);
  return NextResponse.json({ ok: true });
});
