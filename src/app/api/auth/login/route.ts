import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { authenticate, createSession, SESSION_COOKIE } from "@/server/auth";
import { getDb } from "@/server/db";
import { handler, readJson, sessionCookieOptions } from "@/server/http";
import { getProfile } from "@/server/repo";
import * as v from "@/server/validate";

export const POST = handler(async (request: Request) => {
  const body = v.obj(await readJson(request));
  const db = getDb();
  const userId = authenticate(db, v.reqStr(body.email, "Email", 254), typeof body.password === "string" ? body.password : "");
  const { token, expiresAt } = createSession(db, userId);
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
  return NextResponse.json({ user: getProfile(db, userId) });
});
