import { describe, expect, it } from "vitest";
import { base32Encode, currentStep, totpCode, verifyTotp } from "../../src/utils/totp.js";

const secret = Buffer.from("12345678901234567890");

describe("TOTP", () => {
    // RFC 6238 appendix B (SHA-1), truncated to 6 digits.
    it.each([
        [59, "287082"],
        [1111111109, "081804"],
        [1234567890, "005924"],
        [20000000000, "353130"],
    ])("matches the RFC 6238 vector at t=%i", (seconds, code) => {
        expect(totpCode(secret, currentStep(seconds * 1000))).toBe(code);
    });

    it("encodes base32 as in RFC 4648", () => {
        expect(base32Encode(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
    });

    it("tolerates one step of clock drift, not two", () => {
        const now = 1_700_000_000_000;
        const step = currentStep(now);
        expect(verifyTotp(secret, totpCode(secret, step - 1), null, now)).toBe(step - 1);
        expect(verifyTotp(secret, totpCode(secret, step + 1), null, now)).toBe(step + 1);
        expect(verifyTotp(secret, totpCode(secret, step - 2), null, now)).toBeNull();
    });

    it("rejects a code that was already used", () => {
        const now = 1_700_000_000_000;
        const step = currentStep(now);
        expect(verifyTotp(secret, totpCode(secret, step), step, now)).toBeNull();
    });
});
