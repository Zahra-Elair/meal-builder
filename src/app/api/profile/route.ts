import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { handler, readJson, requireUserId } from "@/server/http";
import { updateProfile } from "@/server/repo";
import * as parse from "@/server/parse";
import * as v from "@/server/validate";

export const PUT = handler(async (request: Request) => {
  const userId = await requireUserId();
  const body = v.obj(await readJson(request));
  const prefs = body.preferences === undefined ? undefined : v.obj(body.preferences, "preferences");
  const user = updateProfile(getDb(), userId, {
    displayName: body.displayName === undefined ? undefined : v.str(body.displayName, "Name", { max: 60, optional: true }),
    targets: body.targets === undefined ? undefined : parse.targets(body.targets),
    preferences: prefs === undefined ? undefined : { energyUnit: prefs.energyUnit === "kJ" ? "kJ" : "kcal" },
  });
  return NextResponse.json({ user });
});
