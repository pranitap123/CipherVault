import crypto from "node:crypto";

// RFC 6238 TOTP with the parameters every authenticator app defaults to.
const PERIOD_SECONDS = 30;
const DIGITS = 6;
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export const generateTotpSecret = () => crypto.randomBytes(20);

export function base32Encode(data: Buffer): string {
    let bits = "";
    for (const byte of data) bits += byte.toString(2).padStart(8, "0");
    return (bits.match(/.{1,5}/g) ?? []).map((chunk) => BASE32[parseInt(chunk.padEnd(5, "0"), 2)]).join("");
}

export const currentStep = (now = Date.now()) => Math.floor(now / 1000 / PERIOD_SECONDS);

export function totpCode(secret: Buffer, step: number): string {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(step));
    const digest = crypto.createHmac("sha1", secret).update(counter).digest();
    const offset = digest[digest.length - 1] & 0x0f;
    const value = (digest.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS;
    return value.toString().padStart(DIGITS, "0");
}

/**
 * Returns the matching time step, or null. Accepts one step either side for
 * clock drift, and nothing at or before `lastStep` so codes are single-use.
 */
export function verifyTotp(secret: Buffer, code: string, lastStep: number | null, now = Date.now()): number | null {
    const candidate = Buffer.from(code);
    const step = currentStep(now);
    for (const s of [step - 1, step, step + 1]) {
        if (lastStep !== null && s <= lastStep) continue;
        const expected = Buffer.from(totpCode(secret, s));
        if (candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected)) return s;
    }
    return null;
}

export function otpauthUri(secret: Buffer, email: string): string {
    const label = encodeURIComponent(`CipherVault:${email}`);
    return `otpauth://totp/${label}?secret=${base32Encode(secret)}&issuer=CipherVault`;
}
