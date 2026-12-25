/** Claims extracted from a verified JWT. */
export interface JwtUser {
    id: string;
    email: string;
    role: string;
}
/**
 * Verifies a Better Auth JWT and returns its claims.
 * Rejects malformed, expired, invalid, incorrectly signed tokens and tokens
 * whose issuer/audience do not match the configured Better Auth deployment.
 * Returns null for any failure or a misconfigured env — callers must treat
 * null as "not authenticated".
 */
export declare function verifyJwtToken(token: string): Promise<JwtUser | null>;
