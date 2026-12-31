export const SCOPES = ["files:read", "files:write"] as const;
export type Scope = (typeof SCOPES)[number];

/** A recognisable prefix lets secret scanners spot leaked tokens. */
export const ACCESS_TOKEN_PREFIX = "cvpat_";
