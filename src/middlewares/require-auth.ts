import type { NextFunction, Request, Response } from "express";
import { ObjectId } from "mongodb";
import { db } from "../config/db.ts";
import { AppError } from "../lib/app-error.ts";
import { verifyJwtToken } from "./verifyAuth.ts";

/** Authenticated user attached by requireAuth (from a verified Better Auth JWT). */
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

type UserDoc = {
  _id?: ObjectId | string;
  name?: string;
  email?: string;
  role?: string;
  status?: string;
  banned?: boolean;
  banExpires?: Date | string | null;
};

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

async function findUserById(userId: string): Promise<UserDoc | null> {
  const userCollection = db.collection<UserDoc>("user");

  if (ObjectId.isValid(userId)) {
    const byObjectId = await userCollection.findOne({ _id: new ObjectId(userId) } as never);
    if (byObjectId) return byObjectId;
  }

  // Fallback for adapters storing string ids.
  const byString = await userCollection.findOne({ _id: userId } as never);
  return byString;
}

/**
 * Builds the attached auth user from the DB record.
 * Role/status always come from MongoDB (never from client input or token
 * claims), so blocked users and role changes are enforced immediately.
 */
function toAuthUser(user: UserDoc): AuthUser {
  return {
    id: typeof user._id === "string" ? user._id : (user._id as ObjectId).toString(),
    role: normalizeRole(user.role),
    status: isBlockedUser(user) ? "blocked" : "active",
    name: typeof user.name === "string" ? user.name : "",
    email: typeof user.email === "string" ? user.email : "",
  };
}

/** Reads the Bearer token from the Authorization header (or null). */
function readBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== "string" || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  return authHeader.slice("Bearer ".length).trim() || null;
}

/**
 * Centralized authentication middleware for protected Express routes.
 *
 * JWT Bearer authentication is the ONLY authentication method:
 * 1. Extracts the Bearer token (missing header → 401).
 * 2. Verifies the JWT against Better Auth's JWKS (jose: signature, expiry,
 *    issuer, audience) — invalid/expired/tampered token → 401.
 * 3. Loads the authenticated user from MongoDB using the verified token
 *    identity (never from request bodies or headers).
 * 4. Rejects unknown users (401).
 * 5. Attaches the trusted database user to `req.authUser` (role/status from DB).
 * 6. Passes control to the next middleware.
 *
 * Blocked users are authenticated for read-only access; write/state-changing
 * routes must also use `requireActiveUser` to reject blocked users.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = readBearerToken(req);
    if (!token) {
      throw new AppError(401, "Authentication required. Please sign in.");
    }

    const claims = await verifyJwtToken(token);
    if (!claims) {
      throw new AppError(401, "Your session has expired. Please sign in again.");
    }

    const user = await findUserById(claims.id);
    if (!user || !user._id) {
      throw new AppError(401, "User account not found. Please sign in again.");
    }

    // Attach the DB-backed user (role/status from MongoDB). Blocked users are
    // authenticated but read-only; requireActiveUser blocks write actions.
    req.authUser = toAuthUser(user);
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Optional authentication for routes that are public but gain extra access
 * when signed in (eg. the donation-request list: anonymous callers only see
 * the public pending list, signed-in users see every status).
 *
 * Never rejects: attaches `req.authUser` only when a valid, non-blocked
 * user's Bearer token is present; otherwise the request stays anonymous.
 */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = readBearerToken(req);
    if (token) {
      const claims = await verifyJwtToken(token);
      if (claims) {
        const user = await findUserById(claims.id);
        if (user && user._id && !isBlockedUser(user)) {
          req.authUser = toAuthUser(user);
        }
      }
    }
    next();
  } catch (error) {
    next(error);
  }
}

/** Requires an authenticated, non-blocked user (defense-in-depth after requireAuth). */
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

/** Role guard based on the database user's actual role. Must run after requireAuth. */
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
