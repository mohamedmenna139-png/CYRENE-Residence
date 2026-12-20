import { cookies } from "next/headers";
import { jwtVerify } from "jose";

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET ?? (process.env.NODE_ENV === "production" ? "" : "dev-secret-change-me")
);
const COOKIE_NAME = "cyrene_session";

export type SessionPayload = {
  sub: string;
  email: string;
  role: "ADMIN";
};

/**
 * Stores the token the backend already signed (from POST /auth/login). Since
 * both sides share JWT_SECRET, the token the backend issued verifies here
 * as-is — no need to re-sign it. Only callable from a server context (route
 * handlers, middleware) since it touches cookies().
 */
export function setSessionCookie(token: string) {
  cookies().set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function getSession(): Promise<SessionPayload | null> {
  const token = cookies().get(COOKIE_NAME)?.value;
  if (!token) return null;

  try {
    if (!JWT_SECRET.length) throw new Error("Missing JWT_SECRET");
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

export function destroySession() {
  cookies().delete(COOKIE_NAME);
}
