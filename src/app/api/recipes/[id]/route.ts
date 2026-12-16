import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { handler, readJson, requireUserId } from "@/server/http";
import { getFood, updateRecipe } from "@/server/repo";
import * as parse from "@/server/parse";

export const PUT = handler(async (request: Request, ctx: RouteContext<"/api/recipes/[id]">) => {
  const userId = await requireUserId();
  const { id } = await ctx.params;
  const db = getDb();
  const input = parse.recipe(await readJson(request), (foodId) => getFood(db, userId, foodId));
  return NextResponse.json({ food: updateRecipe(db, userId, id, input) });
});
