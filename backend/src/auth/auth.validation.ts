import { z } from "zod";

export const passwordSchema = z
    .string()
    .min(8, "Password must be at least 8 characters")
    // bcrypt silently ignores everything past 72 bytes.
    .refine((value) => Buffer.byteLength(value) <= 72, "Password must be at most 72 bytes");

const email = z.string().trim().max(254).pipe(z.email("Invalid email address"));
export const nameSchema = z.string().trim().max(100);

export const registerSchema = z.object({ email, password: passwordSchema, name: nameSchema.default("") });
export const loginSchema = z.object({ email, password: z.string().min(1, "Password is required").max(1000) });
export const emailSchema = z.object({ email });
export const tokenSchema = z.object({ token: z.string().min(1, "Token is required").max(200) });
export const resetPasswordSchema = tokenSchema.extend({ password: passwordSchema });

/** A 6-digit authenticator code, or a recovery code. */
export const mfaCodeSchema = z.string().trim().min(6, "Enter your 6-digit code").max(40);
export const mfaLoginSchema = z.object({ mfaToken: z.string().max(2000), code: mfaCodeSchema });
