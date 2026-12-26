import type { NextFunction, Request, Response } from "express";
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
export declare function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void>;
/**
 * Optional authentication for routes that are public but gain extra access
 * when signed in (eg. the donation-request list: anonymous callers only see
 * the public pending list, signed-in users see every status).
 *
 * Never rejects: attaches `req.authUser` only when a valid, non-blocked
 * user's Bearer token is present; otherwise the request stays anonymous.
 */
export declare function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void>;
/** Requires an authenticated, non-blocked user (defense-in-depth after requireAuth). */
export declare function requireActiveUser(req: Request, _res: Response, next: NextFunction): void;
/** Role guard based on the database user's actual role. Must run after requireAuth. */
export declare function requireRole(...roles: AuthUser["role"][]): (req: Request, _res: Response, next: NextFunction) => void;
