import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { deleteSession, SESSION_COOKIE } from "@/server/auth";
import { getDb } from "@/server/db";
import { assertSameOrigin, handler } from "@/server/http";

export const POST = handler(async (request: Request) => {
  assertSameOrigin(request);
  const store = await cookies();
  deleteSession(getDb(), store.get(SESSION_COOKIE)?.value);
  store.delete(SESSION_COOKIE);
  return NextResponse.json({ ok: true });
});
