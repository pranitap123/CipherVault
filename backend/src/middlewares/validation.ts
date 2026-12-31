import type { NextFunction, Request, Response } from "express";
import { z, type ZodType } from "zod";

export const idParams = z.object({ id: z.uuid("Invalid ID") });

/** Replaces req.body with the parsed value. Throws ZodError, handled centrally. */
export function validate(schema: ZodType) {
    return (req: Request, _res: Response, next: NextFunction) => {
        req.body = schema.parse(req.body ?? {});
        next();
    };
}

export function validateParams(schema: ZodType) {
    return (req: Request, _res: Response, next: NextFunction) => {
        schema.parse(req.params);
        next();
    };
}
