import { z } from "zod";
import { paginationSchema } from "../utils/pagination.js";

export const updateRoleSchema = z.object({ role: z.enum(["USER", "ADMIN"]) });
export const listUsersSchema = paginationSchema.extend({ search: z.string().trim().max(254).optional() });
