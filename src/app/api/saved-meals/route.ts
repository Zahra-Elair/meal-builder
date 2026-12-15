import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { handler, readJson, requireUserId } from "@/server/http";
import { createSavedMeal, listSavedMeals } from "@/server/repo";
import * as parse from "@/server/parse";

export const GET = handler(async () => {
  const userId = await requireUserId();
  return NextResponse.json({ savedMeals: listSavedMeals(getDb(), userId) });
});

export const POST = handler(async (request: Request) => {
  const userId = await requireUserId();
  const savedMeal = createSavedMeal(getDb(), userId, parse.savedMeal(await readJson(request)));
  return NextResponse.json({ savedMeal }, { status: 201 });
});
