import { describe, expect, it } from "vitest";
import { detectMimeType, sanitiseFilename } from "../../src/files/files.validation.js";

describe("sanitiseFilename", () => {
    it.each([
        ["report.pdf", "report.pdf"],
        ["../../etc/passwd", "passwd"],
        ["C:\\temp\\a.png", "a.png"],
        ["evil\r\nSet-Cookie: x.pdf", "evilSet-Cookie: x.pdf"],
        ["invoice\u202efdp.exe", "invoicefdp.exe"],
        ["रिपोर्ट.pdf", "रिपोर्ट.pdf"],
        ["", "untitled"],
    ])("%j becomes %j", (input, expected) => {
        expect(sanitiseFilename(input)).toBe(expected);
    });
});

describe("detectMimeType", () => {
    it("recognises supported files by content", () => {
        expect(detectMimeType(Buffer.from("%PDF-1.4"))).toBe("application/pdf");
        expect(detectMimeType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
        expect(detectMimeType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    });

    it("rejects everything else, including truncated signatures", () => {
        expect(detectMimeType(Buffer.from("<html>"))).toBeNull();
        expect(detectMimeType(Buffer.from([0xff, 0xd8]))).toBeNull();
        expect(detectMimeType(Buffer.alloc(0))).toBeNull();
    });
});
