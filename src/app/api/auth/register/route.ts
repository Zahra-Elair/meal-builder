import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createSession, registerUser, SESSION_COOKIE } from "@/server/auth";
import { getDb } from "@/server/db";
import { handler, readJson, sessionCookieOptions } from "@/server/http";
import { getProfile } from "@/server/repo";
import * as v from "@/server/validate";

export const POST = handler(async (request: Request) => {
  const body = v.obj(await readJson(request));
  const db = getDb();
  const userId = registerUser(db, {
    email: v.reqStr(body.email, "Email", 254),
    password: typeof body.password === "string" ? body.password : "",
    displayName: v.str(body.displayName, "Name", { max: 60, optional: true }),
  });
  const { token, expiresAt } = createSession(db, userId);
  (await cookies()).set(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
  return NextResponse.json({ user: getProfile(db, userId) }, { status: 201 });
});
