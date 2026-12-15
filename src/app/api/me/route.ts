import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { currentUserId, handler } from "@/server/http";
import { getProfile, listFavouriteIds, recentFoodIds } from "@/server/repo";

/** Current user (or null for guests) plus favourite and recently used food ids. */
export const GET = handler(async () => {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ user: null, favourites: [], recent: [] });
  const db = getDb();
  return NextResponse.json({ user: getProfile(db, userId), favourites: listFavouriteIds(db, userId), recent: recentFoodIds(db, userId) });
});
