import type { AuthContext } from "../middlewares/authenticate.js";

declare global {
    namespace Express {
        interface Request {
            /** Set by authenticate(). Read it through authOf(), which fails closed. */
            auth?: AuthContext;
        }
    }
}

export {};
