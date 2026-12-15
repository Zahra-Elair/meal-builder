import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { AuthError, SESSION_COOKIE, userIdForToken } from "./auth";
import { getDb } from "./db";
import { NotFoundError } from "./repo";
import { ValidationError } from "./validate";

export class UnauthorizedError extends Error {
  readonly status = 401;
  constructor() {
    super("Please sign in to do this.");
  }
}

export async function currentUserId(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return userIdForToken(getDb(), token);
}

export async function requireUserId(): Promise<string> {
  const id = await currentUserId();
  if (!id) throw new UnauthorizedError();
  return id;
}

/**
 * Parses a JSON body. Mutating requests must be same-origin JSON — together with the
 * SameSite=Lax session cookie this blocks cross-site request forgery.
 */
export async function readJson(request: Request): Promise<unknown> {
  assertSameOrigin(request);
  if (!request.headers.get("content-type")?.includes("application/json")) {
    throw new ValidationError("Expected a JSON body");
  }
  try {
    return await request.json();
  } catch {
    throw new ValidationError("Invalid JSON body");
  }
}

/** Mutations without a body (DELETE) still get the same-origin check. */
export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) throw new ValidationError("Cross-origin request rejected");
}

export function errorResponse(err: unknown) {
  if (err instanceof ValidationError || err instanceof AuthError || err instanceof NotFoundError || err instanceof UnauthorizedError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof RangeError) return NextResponse.json({ error: err.message }, { status: 400 });
  console.error(err);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

/** Wraps a route handler so thrown domain errors become JSON error responses. */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export function sessionCookieOptions(expires: Date) {
  return { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", expires };
}
