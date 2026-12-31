import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

// `typ` keeps the two kinds apart: an MFA challenge, issued after only the
// first factor, must never be accepted as an access token.
type TokenType = "access" | "mfa";

function sign(typ: TokenType, claims: object, expiresIn: number) {
    return jwt.sign({ ...claims, typ }, env.JWT_SECRET, { algorithm: "HS256", expiresIn });
}

function verify(typ: TokenType, token: string): jwt.JwtPayload | null {
    try {
        const claims = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
        return typeof claims === "object" && claims.typ === typ ? claims : null;
    } catch {
        return null;
    }
}

export const signAccessToken = (userId: string, sessionId: string) =>
    sign("access", { sub: userId, sid: sessionId }, env.ACCESS_TOKEN_TTL_SECONDS);

export function verifyAccessToken(token: string): { sessionId: string } | null {
    const claims = verify("access", token);
    return typeof claims?.sid === "string" ? { sessionId: claims.sid } : null;
}

export const signMfaChallenge = (userId: string) => sign("mfa", { sub: userId }, 5 * 60);
export const verifyMfaChallenge = (token: string): string | null => verify("mfa", token)?.sub ?? null;
