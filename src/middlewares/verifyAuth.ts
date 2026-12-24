import type { Request, Response, NextFunction } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";

/**
 * Better Auth JWT verification (jose + remote JWKS).
 *
 * The web app runs Better Auth with the official `jwt()` plugin, which signs
 * tokens with a key pair served at `${BETTER_AUTH_URL}/api/auth/jwks`. This
 * module verifies Bearer JWTs against that JWKS — no shared secret needed.
 */

/** Better Auth base URL from env (the app that issues the tokens). */
function authBaseUrl(): string {
  return (process.env.BETTER_AUTH_URL ?? "").replace(/\/+$/, "");
}

/** Origin used for the JWKS endpoint and iss/aud checks (matches Better Auth). */
function authOrigin(): string {
  const base = authBaseUrl();
  if (!base) return "";
  try {
    return new URL(base).origin;
  } catch {
    return base;
  }
}

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;
let jwksOrigin = "";

/** Lazy JWKS client (rebuilt if the configured origin ever changes). */
function getJwks(): ReturnType<typeof createRemoteJWKSet> {
  const origin = authOrigin();
  if (!origin) {
    throw new Error("BETTER_AUTH_URL is not configured for JWT verification.");
  }
  if (!jwks || jwksOrigin !== origin) {
    jwksOrigin = origin;
    jwks = createRemoteJWKSet(new URL(`${origin}/api/auth/jwks`));
  }
  return jwks;
}

/** Claims extracted from a verified JWT. */
export interface JwtUser {
  id: string;
  email: string;
  role: string;
}

/**
 * Verifies a Better Auth JWT and returns its claims.
 * Returns null for missing/invalid/expired tokens or a misconfigured env —
 * callers must treat null as "not authenticated".
 */
export async function verifyJwtToken(token: string): Promise<JwtUser | null> {
  if (!token) return null;
  const origin = authOrigin();
  if (!origin) return null;
  // Better Auth signs with its configured baseURL as iss/aud; accept both the
  // normalized origin and the raw env value so a trailing slash can't break
  // verification.
  const base = authBaseUrl();
  const issuers = Array.from(new Set([origin, base].filter(Boolean)));
  try {
    const { payload } = await jwtVerify(token, getJwks(), {
      issuer: issuers,
      audience: issuers,
    });
    if (!payload.sub) return null;
    return {
      id: payload.sub,
      email: typeof payload.email === "string" ? payload.email : "",
      role: typeof payload.role === "string" ? payload.role : "donor",
    };
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: string;
  };
}

/** Standalone Bearer-JWT guard (authentication only, no role check). */
export const verifyAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication token is required",
      });
    }

    const token = authHeader.slice("Bearer ".length).trim();
    const claims = await verifyJwtToken(token);

    if (!claims) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired authentication token",
      });
    }

    req.user = claims;
    next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token",
    });
  }
};
