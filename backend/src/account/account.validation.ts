import { z } from "zod";
import { mfaCodeSchema, nameSchema, passwordSchema } from "../auth/auth.validation.js";
import { SCOPES } from "./scopes.js";

const currentPassword = z.string().min(1, "Password is required").max(1000);

export const updateProfileSchema = z.object({ name: nameSchema });
export const changePasswordSchema = z.object({ currentPassword, newPassword: passwordSchema });
export const enableMfaSchema = z.object({ code: mfaCodeSchema });
export const disableMfaSchema = z.object({ password: currentPassword, code: mfaCodeSchema });
export const createTokenSchema = z.object({
    name: z.string().trim().min(1, "Name is required").max(100),
    scopes: z.array(z.enum(SCOPES)).min(1, "Choose at least one scope").max(SCOPES.length),
    expiresInDays: z.number().int().min(1).max(365).default(30),
});
