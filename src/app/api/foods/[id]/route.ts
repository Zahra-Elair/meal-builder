import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { assertSameOrigin, handler, readJson, requireUserId } from "@/server/http";
import { deleteCustomFood, updateCustomFood } from "@/server/repo";
import * as parse from "@/server/parse";

export const PUT = handler(async (request: Request, ctx: RouteContext<"/api/foods/[id]">) => {
  const userId = await requireUserId();
  const { id } = await ctx.params;
  const food = updateCustomFood(getDb(), userId, id, parse.customFood(await readJson(request)));
  return NextResponse.json({ food });
});

export const DELETE = handler(async (request: Request, ctx: RouteContext<"/api/foods/[id]">) => {
  assertSameOrigin(request);
  const userId = await requireUserId();
  const { id } = await ctx.params;
  deleteCustomFood(getDb(), userId, id);
  return NextResponse.json({ ok: true });
});
