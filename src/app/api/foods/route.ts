import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { currentUserId, handler, readJson, requireUserId } from "@/server/http";
import { createCustomFood, listFoods } from "@/server/repo";
import * as parse from "@/server/parse";

/** Shared public library + the signed-in user's custom foods. */
export const GET = handler(async () => {
  const userId = await currentUserId();
  return NextResponse.json({ foods: listFoods(getDb(), userId) });
});

export const POST = handler(async (request: Request) => {
  const userId = await requireUserId();
  const food = createCustomFood(getDb(), userId, parse.customFood(await readJson(request)));
  return NextResponse.json({ food }, { status: 201 });
});
