import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { handler, readJson, requireUserId } from "@/server/http";
import { listFavouriteIds, setFavourite } from "@/server/repo";
import * as v from "@/server/validate";

/** Body: { foodId, favourite: boolean } */
export const POST = handler(async (request: Request) => {
  const userId = await requireUserId();
  const body = v.obj(await readJson(request));
  const db = getDb();
  setFavourite(db, userId, v.reqStr(body.foodId, "foodId"), body.favourite !== false);
  return NextResponse.json({ favourites: listFavouriteIds(db, userId) });
});
