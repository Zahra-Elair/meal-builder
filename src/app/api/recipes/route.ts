import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { handler, readJson, requireUserId } from "@/server/http";
import { createRecipe, getFood } from "@/server/repo";
import * as parse from "@/server/parse";

/** Saves the user's own recipe as a food in their library. */
export const POST = handler(async (request: Request) => {
  const userId = await requireUserId();
  const db = getDb();
  const input = parse.recipe(await readJson(request), (id) => getFood(db, userId, id));
  return NextResponse.json({ food: createRecipe(db, userId, input) }, { status: 201 });
});
