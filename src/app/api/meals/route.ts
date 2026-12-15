import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { handler, readJson, requireUserId } from "@/server/http";
import { createMeal, listMealsForDate } from "@/server/repo";
import * as parse from "@/server/parse";
import * as v from "@/server/validate";

export const GET = handler(async (request: Request) => {
  const userId = await requireUserId();
  const date = v.date(new URL(request.url).searchParams.get("date"));
  return NextResponse.json({ meals: listMealsForDate(getDb(), userId, date) });
});

export const POST = handler(async (request: Request) => {
  const userId = await requireUserId();
  const meal = createMeal(getDb(), userId, parse.meal(await readJson(request)));
  return NextResponse.json({ meal }, { status: 201 });
});
