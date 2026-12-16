import { NextResponse } from "next/server";
import { MAX_RECIPE_TEXT } from "@/lib/recipe";
import { readRecipeText } from "@/server/ai";
import { getDb } from "@/server/db";
import { currentUserId, handler, readJson } from "@/server/http";
import { listFoods } from "@/server/repo";
import { obj, reqStr } from "@/server/validate";

/** Reads a described recipe into ingredient amounts (with AI estimates for unknown ingredients). Works for guests too. */
export const POST = handler(async (request: Request) => {
  const body = obj(await readJson(request));
  const text = reqStr(body.text, "Recipe", MAX_RECIPE_TEXT);
  const userId = await currentUserId();
  return NextResponse.json(await readRecipeText(text, listFoods(getDb(), userId)));
});
