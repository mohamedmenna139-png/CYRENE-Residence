import { NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { setSessionCookie, destroySession } from "@/lib/auth";

/**
 * Same-origin bridge between the client login form and the httpOnly session
 * cookie. The backend's POST /auth/login (proxied through /api) returns the
 * JWT as plain JSON — it can't set an httpOnly cookie on this app's own
 * origin itself (that's a different origin/port from its own point of view).
 * The client calls this route right after a successful login to store the
 * token as an httpOnly cookie here instead.
 */
export async function POST(request: Request) {
  const { token } = (await request.json()) as { token?: string };
  if (!token) {
    return NextResponse.json({ message: "Missing token" }, { status: 400 });
  }
  const secret = process.env.JWT_SECRET ?? (process.env.NODE_ENV === "production" ? "" : "dev-secret-change-me");

  if (!secret) {
    return NextResponse.json(
      { message: "Missing JWT_SECRET" },
      { status: 503 }
    );
  }

  try {
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(secret),
      { algorithms: ["HS256"] }
    );

    if (payload.role !== "ADMIN" || typeof payload.sub !== "string") {
      return NextResponse.json(
        { message: "Admin access required" },
        { status: 403 }
      );
    }
  } catch {
    return NextResponse.json(
      { message: "Invalid or expired session" },
      { status: 401 }
    );
  }

  setSessionCookie(token);
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  destroySession();
  return NextResponse.json({ ok: true });
}
