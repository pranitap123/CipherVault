import type { NextFunction, Request, Response } from "express";
import type { Role } from "@prisma/client";
import { ApiError } from "../errors/ApiError.js";
import { authOf } from "./authenticate.js";

/**
 * Gates a route by role. Must run after authenticate(), which proves who the
 * caller is; this decides whether they are allowed here.
 */
export function authorize(...allowedRoles: Role[]) {
    return (req: Request, _res: Response, next: NextFunction) => {
        if (!allowedRoles.includes(authOf(req).role)) throw ApiError.forbidden("Forbidden: insufficient role");
        next();
    };
}
