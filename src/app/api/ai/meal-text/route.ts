import { NextResponse } from "next/server";
import { MAX_MEAL_TEXT } from "@/lib/meal-text";
import { readMealText } from "@/server/ai";
import { getDb } from "@/server/db";
import { currentUserId, handler, readJson } from "@/server/http";
import { listFoods } from "@/server/repo";
import { obj, reqStr } from "@/server/validate";

/** Reads a typed meal description into library foods and portions. Works for guests too. */
export const POST = handler(async (request: Request) => {
  const body = obj(await readJson(request));
  const text = reqStr(body.text, "Description", MAX_MEAL_TEXT);
  const userId = await currentUserId();
  const result = await readMealText(text, listFoods(getDb(), userId));
  return NextResponse.json(result);
});
