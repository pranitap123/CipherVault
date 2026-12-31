import zlib from "node:zlib";
import prisma from "../config/prisma.js";
import { AuditAction } from "../audit/audit.types.js";
import { storeFile } from "../files/filesService.js";

/** A one-page PDF with a title and a few lines of text. */
export function samplePdf(title: string, lines: string[]): Buffer {
    const escape = (text: string) => text.replace(/[\\()]/g, "\\$&");
    const row = (font: string, y: number, text: string) => `BT /${font} Tf 64 ${y} Td (${escape(text)}) Tj ET`;
    const content = [
        row("B 22", 750, title),
        ...lines.map((line, i) => row("R 12", 710 - i * 22, line)),
        row("R 9", 48, "Sample document made for the CipherVault demo. Every detail is invented."),
    ].join("\n");
    const font = (name: string) =>
        `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
    const objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /R 5 0 R /B 6 0 R >> >> >>",
        `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
        font("Helvetica"),
        font("Helvetica-Bold"),
    ];
    let pdf = "%PDF-1.4\n";
    const offsets = objects.map((body, i) => {
        const offset = pdf.length;
        pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
        return offset;
    });
    const start = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    pdf += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
    return Buffer.from(pdf, "latin1");
}

/** A floor plan: dark walls with gaps for doors, on white. */
export function floorPlanPng(): Buffer {
    const width = 900;
    const height = 640;
    const pixels = Buffer.alloc((width + 1) * height, 255);
    const fill = (x: number, y: number, w: number, h: number, shade: number) => {
        for (let row = y; row < y + h; row++) pixels.fill(shade, row * (width + 1) + 1 + x, row * (width + 1) + 1 + x + w);
    };
    fill(60, 60, 780, 520, 236); // floor
    for (const [x, y, w, h] of [[60, 60, 780, 12], [60, 568, 780, 12], [60, 60, 12, 520], [828, 60, 12, 520], [470, 60, 10, 200], [470, 340, 10, 240], [60, 330, 270, 10], [400, 330, 80, 10], [640, 330, 200, 10]]) {
        fill(x, y, w, h, 40);
    }
    fill(180, 568, 90, 12, 255); // front door
    for (const [x, y, w] of [[140, 60, 200], [560, 60, 200], [560, 568, 200]]) fill(x, y + 4, w, 4, 200); // windows
    for (let y = 0; y < height; y++) pixels[y * (width + 1)] = 0; // no row filter

    const chunk = (type: string, data: Buffer) => {
        const body = Buffer.concat([Buffer.from(type), data]);
        const length = Buffer.alloc(4);
        length.writeUInt32BE(data.length);
        const checksum = Buffer.alloc(4);
        checksum.writeUInt32BE(zlib.crc32(body));
        return Buffer.concat([length, body, checksum]);
    };
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header[8] = 8; // bits per pixel, greyscale
    return Buffer.concat([
        Buffer.from("89504e470d0a1a0a", "hex"),
        chunk("IHDR", header),
        chunk("IDAT", zlib.deflateSync(pixels)),
        chunk("IEND", Buffer.alloc(0)),
    ]);
}

interface Sample {
    name: string;
    folder?: string;
    daysAgo: number;
    data: Buffer;
    favorite?: boolean;
    trashed?: boolean;
}

const MEMBER_FILES: Sample[] = [
    { name: "Rental agreement.pdf", folder: "Apartment", daysAgo: 212, favorite: true, data: samplePdf("Rental agreement", ["Property: 14 Alder Street, Apartment 3", "Term: 12 months, renewing yearly", "Monthly rent: 1,150.00, due on the 1st", "Deposit: 2,300.00, held by the tenancy scheme", "Notice period: two months in writing"]) },
    { name: "Floor plan.png", folder: "Apartment", daysAgo: 211, data: floorPlanPng() },
    { name: "Contents insurance.pdf", folder: "Apartment", daysAgo: 96, data: samplePdf("Contents insurance schedule", ["Policy: HC-204418", "Cover: 35,000.00 for household contents", "Excess: 150.00 per claim", "Bicycles away from home: included"]) },
    { name: "Tax return 2025.pdf", folder: "Taxes", daysAgo: 58, data: samplePdf("Tax return 2025", ["Employment income: 41,280.00", "Tax already paid: 6,912.00", "Allowable expenses: 640.00", "Refund due: 128.00"]) },
    { name: "Payslip November.pdf", folder: "Taxes", daysAgo: 31, data: samplePdf("Payslip, November", ["Gross pay: 3,440.00", "Income tax: 576.00", "Pension: 172.00", "Net pay: 2,692.00"]) },
    { name: "Lisbon flight.pdf", folder: "Travel", daysAgo: 12, data: samplePdf("Booking confirmation", ["Reference: QK7T2M", "Outbound: Friday, 09:40, seat 14A", "Return: Tuesday, 18:15, seat 11C", "Cabin bag included"]) },
    { name: "Washing machine warranty.pdf", daysAgo: 140, data: samplePdf("Extended warranty", ["Product: 8 kg washing machine", "Cover: parts and labour, five years", "Claims: call before arranging any repair"]) },
    { name: "CV.pdf", daysAgo: 5, favorite: true, data: samplePdf("Riley Marsh", ["Data analyst, six years of experience", "Skills: SQL, Python, clear writing", "Languages: English, Portuguese"]) },
    { name: "Old gym contract.pdf", daysAgo: 300, trashed: true, data: samplePdf("Gym membership", ["Status: cancelled"]) },
];
const ADMIN_FILES: Sample[] = [
    { name: "Access review Q4.pdf", daysAgo: 9, data: samplePdf("Access review, Q4", ["Accounts reviewed: 2", "Admins: 1", "Changes needed: none"]) },
];

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

async function addFiles(ownerId: string, samples: Sample[]) {
    if (await prisma.file.count({ where: { ownerId } })) return 0;

    const folders = new Map<string, string>();
    for (const name of new Set(samples.flatMap((sample) => sample.folder ?? []))) {
        const folder =
            (await prisma.folder.findFirst({ where: { ownerId, name, parentId: null } })) ??
            (await prisma.folder.create({ data: { ownerId, name } }));
        folders.set(name, folder.id);
    }
    const now = Date.now();
    const log = (action: AuditAction, resource: string | undefined, createdAt: Date) =>
        prisma.auditLog.create({ data: { userId: ownerId, action, resource, createdAt } });

    for (const { name, folder, daysAgo, data, favorite, trashed } of samples) {
        const createdAt = new Date(now - daysAgo * DAY);
        const file = await storeFile(ownerId, { name, data, folderId: folder && folders.get(folder) });
        const deletedAt = trashed ? new Date(now - 2 * DAY) : null;
        await prisma.file.update({ where: { id: file.id }, data: { createdAt, favorite, deletedAt } });
        await log(AuditAction.USER_LOGIN, undefined, new Date(createdAt.getTime() - 60_000));
        await log(AuditAction.FILE_UPLOAD, name, createdAt);
        if (deletedAt) await log(AuditAction.FILE_DELETE, name, deletedAt);
    }
    return samples.length;
}

/** Fills the demo accounts with sample documents. Leaves an account alone if it already has files. */
export async function addDemoContent(memberId: string, adminId: string) {
    return (await addFiles(memberId, MEMBER_FILES)) + (await addFiles(adminId, ADMIN_FILES));
}
