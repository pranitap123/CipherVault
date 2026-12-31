import crypto from "node:crypto";

/** 256 bits of randomness, URL-safe. */
export const randomToken = () => crypto.randomBytes(32).toString("base64url");

/**
 * Tokens are stored only as SHA-256 digests. A slow hash would add nothing:
 * unlike passwords, these inputs are high-entropy and cannot be guessed.
 */
export const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
