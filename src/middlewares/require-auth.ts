import type { Request, Response, NextFunction } from "express";
import { AppError } from "../lib/app-error.ts";

/**
 * Middleware that verifies the authenticated user from the Better Auth session/JWT
 * and attaches it to `req.user`.
 *
 * In a full implementation, this would verify a JWT token or session cookie.
 * For now, it checks if the user is already attached and provides a 401 if no
 * authenticated user found.
 *
 * TODO: When Better Auth JWT middleware is integrated, this should verify the
 * token signature and extract the user ID from the verified token claims.
 */
export function verifyAuth(req: Request, _res: Response, next: NextFunction) {
  const user = (req as any).user;

  if (!user || !user.id) {
    throw AppError.unauthorized("Unauthenticated");
  }

  // Attach the verified user ID for use in controllers
  (req as any).userId = user.id;
  next();
}