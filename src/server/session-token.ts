import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

function secret(): string {
  const value = process.env.AUTH_SECRET;
  if (value && value.length >= 16) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET (16+ characters) must be set to use demo sign-in in production.");
  }
  return "camp-man-development-secret-change-me";
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

/** `userId.expiry.signature`: a tamper-proof demo session cookie. */
export function createSessionToken(userId: string, now = Date.now()): { token: string; maxAge: number } {
  const expires = Math.floor(now / 1000) + MAX_AGE_SECONDS;
  const payload = `${userId}.${expires}`;
  return { token: `${payload}.${sign(payload)}`, maxAge: MAX_AGE_SECONDS };
}

export function verifySessionToken(token: string | undefined, now = Date.now()): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userId, expires, signature] = parts as [string, string, string];
  const expected = sign(`${userId}.${expires}`);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (Number(expires) * 1000 < now) return null;
  return /^[0-9a-f-]{36}$/i.test(userId) ? userId : null;
}

export const SESSION_MAX_AGE = MAX_AGE_SECONDS;
