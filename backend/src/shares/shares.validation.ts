import { z } from "zod";

export const createShareSchema = z.object({
    expiresInHours: z
        .number()
        .int()
        .min(1)
        .max(30 * 24)
        .default(24),
    password: z.string().min(4, "Password must be at least 4 characters").max(72).optional(),
    maxDownloads: z.number().int().min(1).max(1000).optional(),
});

export const openShareSchema = z.object({
    token: z.string().min(1).max(200),
    password: z.string().max(200).optional(),
});
