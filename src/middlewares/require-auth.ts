import type { NextFunction, Request, Response } from "express";
import { ObjectId } from "mongodb";
import { db } from "../config/db.ts";
import { AppError } from "../lib/app-error.ts";

/** Authenticated user attached by requireAuth (from Better Auth session). */
export interface AuthUser {
  id: string;
  role: "admin" | "volunteer" | "donor";
  status: "active" | "blocked";
  name: string;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

type SessionDoc = {
  token?: string;
  userId?: string | ObjectId;
  expiresAt?: Date | string;
};

type UserDoc = {
  _id?: ObjectId | string;
  name?: string;
  email?: string;
  role?: string;
  status?: string;
  banned?: boolean;
  banExpires?: Date | string | null;
};

const SESSION_COOKIE_NAMES = [
  "__Secure-better-auth.session_token",
  "better-auth.session_token",
];

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
}

function readSessionToken(req: Request): string | undefined {
  const cookies = parseCookies(req.headers.cookie);
  for (const name of SESSION_COOKIE_NAMES) {
    const value = cookies[name];
    if (value) {
      // Better Auth may append a signature after '.' in cookie value.
      return value;
    }
  }

  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice("Bearer ".length).trim();
    if (token) return token;
  }

  const headerToken = req.headers["x-session-token"];
  if (typeof headerToken === "string" && headerToken.trim()) {
    return headerToken.trim();
  }

  return undefined;
}

function toDate(value: Date | string | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function normalizeRole(value: unknown): AuthUser["role"] {
  const role = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (role === "admin" || role === "volunteer" || role === "donor") return role;
  return "donor";
}

function isBlockedUser(user: UserDoc): boolean {
  const status = typeof user.status === "string" ? user.status.trim().toLowerCase() : "active";
  if (status === "blocked") return true;
  if (user.banned === true) {
    const expires = toDate(user.banExpires ?? undefined);
    if (!expires) return true; // banned with no expiry = blocked
    return expires.getTime() > Date.now();
  }
  return false;
}

async function findUserBySessionUserId(userId: string | ObjectId): Promise<UserDoc | null> {
  const userCollection = db.collection<UserDoc>("user");
  const idString = typeof userId === "string" ? userId : userId.toString();

  if (ObjectId.isValid(idString)) {
    const byObjectId = await userCollection.findOne({ _id: new ObjectId(idString) } as never);
    if (byObjectId) return byObjectId;
  }

  // Fallback for adapters storing string ids.
  const byString = await userCollection.findOne({ _id: idString } as never);
  return byString;
}

/**
 * Verifies the signed-in user from the existing Better Auth session stored in MongoDB.
 * (No JWT.) Reads the Better Auth session cookie/token, validates expiry server-side,
 * then loads the current user record.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const rawToken = readSessionToken(req);
    if (!rawToken) {
      throw new AppError(401, "Authentication required. Please sign in.");
    }

    // Better Auth cookie value can be "<token>.<signature>"; the DB stores the token.
    const token = rawToken.includes(".") ? rawToken.split(".")[0] : rawToken;

    const session = await db.collection<SessionDoc>("session").findOne({ token });
    if (!session) {
      throw new AppError(401, "Your session is invalid. Please sign in again.");
    }

    const expiresAt = toDate(session.expiresAt);
    if (!expiresAt || expiresAt.getTime() <= Date.now()) {
      throw new AppError(401, "Your session has expired. Please sign in again.");
    }

    if (!session.userId) {
      throw new AppError(401, "Your session is invalid. Please sign in again.");
    }

    const user = await findUserBySessionUserId(session.userId);
    if (!user || !user._id) {
      throw new AppError(401, "User account not found. Please sign in again.");
    }

    req.authUser = {
      id: typeof user._id === "string" ? user._id : user._id.toString(),
      role: normalizeRole(user.role),
      status: isBlockedUser(user) ? "blocked" : "active",
      name: typeof user.name === "string" ? user.name : "",
      email: typeof user.email === "string" ? user.email : "",
    };

    next();
  } catch (error) {
    next(error);
  }
}

/** Requires an authenticated, non-blocked user. */
export function requireActiveUser(req: Request, _res: Response, next: NextFunction): void {
  const user = req.authUser;
  if (!user) {
    next(new AppError(401, "Authentication required. Please sign in."));
    return;
  }
  if (user.status === "blocked") {
    next(new AppError(403, "Your account is blocked. You cannot perform this action."));
    return;
  }
  next();
}

/** Role guard. Must run after requireAuth. */
export function requireRole(...roles: AuthUser["role"][]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const user = req.authUser;
    if (!user) {
      next(new AppError(401, "Authentication required. Please sign in."));
      return;
    }
    if (!roles.includes(user.role)) {
      next(new AppError(403, "You do not have permission to perform this action."));
      return;
    }
    next();
  };
}
