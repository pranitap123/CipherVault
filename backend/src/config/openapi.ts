import { z, type ZodType } from "zod";
import { env } from "./env.js";
import * as account from "../account/account.validation.js";
import { SCOPES } from "../account/scopes.js";
import * as admin from "../admin/admin.validation.js";
import { auditQuerySchema } from "../audit/auditService.js";
import * as auth from "../auth/auth.validation.js";
import * as files from "../files/files.validation.js";
import { createFolderSchema, updateFolderSchema } from "../folders/foldersRouter.js";
import * as shares from "../shares/shares.validation.js";

// Request schemas are the same Zod objects that validate requests, and a test
// checks that every route appears here, so the docs can't drift from the code.

type Access = "public" | "cookie" | "session" | "token";
interface Operation {
    summary: string;
    description?: string;
    access: Access;
    status?: number;
    body?: ZodType;
    query?: ZodType;
    response?: string;
    errors?: number[];
}

const toSchema = (schema: ZodType) => {
    const { $schema: _, ...json } = z.toJSONSchema(schema, { io: "input", target: "openapi-3.0" });
    return json;
};

const operations: Record<string, Operation> = {
    "POST /auth/register": { summary: "Create an account", description: "Signs in and emails a verification link.", access: "public", status: 201, body: auth.registerSchema, response: "Session", errors: [409, 429] },
    "POST /auth/login": { summary: "Sign in", description: "Returns a session, or `{ mfaRequired, mfaToken }` when two-factor authentication is on.", access: "public", body: auth.loginSchema, response: "Session", errors: [401, 429] },
    "POST /auth/login/mfa": { summary: "Finish signing in with a second factor", description: "Accepts an authenticator code or a recovery code.", access: "public", body: auth.mfaLoginSchema, response: "Session", errors: [401, 429] },
    "POST /auth/refresh": { summary: "Rotate the refresh token", description: "Reads the httpOnly `cv_refresh` cookie and returns a new access token. Replaying a spent refresh token revokes the session.", access: "cookie", response: "Session", errors: [401, 403] },
    "POST /auth/logout": { summary: "Sign out", access: "cookie", status: 204, errors: [403] },
    "GET /auth/me": { summary: "Get the current user", access: "session", response: "UserResponse" },
    "POST /auth/verify-email": { summary: "Confirm an email address", access: "public", body: auth.tokenSchema, response: "Message", errors: [429] },
    "POST /auth/verify-email/resend": { summary: "Send another verification email", access: "session", status: 202, response: "Message", errors: [429] },
    "POST /auth/forgot-password": { summary: "Request a password reset email", description: "Always succeeds, so it can't be used to find out who has an account.", access: "public", status: 202, body: auth.emailSchema, response: "Message", errors: [429] },
    "POST /auth/reset-password": { summary: "Set a new password from an emailed link", description: "Also revokes every session and access token.", access: "public", body: auth.resetPasswordSchema, response: "Message", errors: [429] },

    "PATCH /account": { summary: "Update your profile", access: "session", body: account.updateProfileSchema, response: "UserResponse" },
    "POST /account/password": { summary: "Change your password", description: "Signs out every other session.", access: "session", body: account.changePasswordSchema, response: "Message", errors: [429] },
    "GET /account/sessions": { summary: "List signed-in devices", access: "session" },
    "DELETE /account/sessions": { summary: "Sign out every other device", access: "session" },
    "DELETE /account/sessions/{id}": { summary: "Sign out one device", access: "session", status: 204, errors: [404] },
    "POST /account/mfa/setup": { summary: "Start setting up two-factor authentication", access: "session", errors: [409] },
    "POST /account/mfa/enable": { summary: "Turn on two-factor authentication", description: "Returns recovery codes, once.", access: "session", body: account.enableMfaSchema, errors: [409, 429] },
    "POST /account/mfa/disable": { summary: "Turn off two-factor authentication", access: "session", status: 204, body: account.disableMfaSchema, errors: [409, 429] },
    "GET /account/tokens": { summary: "List personal access tokens", access: "session" },
    "POST /account/tokens": { summary: "Create a personal access token", description: `Returned once. Scopes: ${SCOPES.join(", ")}.`, access: "session", status: 201, body: account.createTokenSchema, errors: [409] },
    "DELETE /account/tokens/{id}": { summary: "Revoke a personal access token", access: "session", status: 204, errors: [404] },
    "GET /account/activity": { summary: "Search your own audit log", access: "session", query: auditQuerySchema, response: "AuditLogPage" },

    "GET /files": { summary: "List your files", access: "token", query: files.listFilesSchema, response: "FilePage" },
    "POST /files": { summary: "Upload and encrypt a file", description: `PDF, PNG or JPEG, up to ${env.MAX_UPLOAD_BYTES} bytes.`, access: "token", status: 201, response: "FileResponse", errors: [413, 415] },
    "GET /files/stats": { summary: "Get storage usage", access: "token" },
    "DELETE /files/trash": { summary: "Empty the trash", access: "token" },
    "GET /files/{id}": { summary: "Decrypt and download a file", access: "token", errors: [404] },
    "PATCH /files/{id}": { summary: "Rename, move or favorite a file", access: "token", body: files.updateFileSchema, response: "FileResponse", errors: [404] },
    "DELETE /files/{id}": { summary: "Move a file to the trash", description: "Deleting a file that is already in the trash removes it permanently.", access: "token", response: "Message", errors: [404] },
    "POST /files/{id}/restore": { summary: "Restore a file from the trash", access: "token", response: "Message", errors: [404] },
    "POST /files/{id}/shares": { summary: "Create a share link", description: "The URL is returned once.", access: "session", status: 201, body: shares.createShareSchema, errors: [404] },

    "GET /folders": { summary: "List all your folders", access: "token" },
    "POST /folders": { summary: "Create a folder", access: "token", status: 201, body: createFolderSchema, errors: [404, 409] },
    "PATCH /folders/{id}": { summary: "Rename or move a folder", access: "token", body: updateFolderSchema, errors: [404, 409] },
    "DELETE /folders/{id}": { summary: "Delete an empty folder", access: "token", status: 204, errors: [404, 409] },

    "GET /shares": { summary: "List your active share links", access: "session" },
    "DELETE /shares/{id}": { summary: "Revoke a share link", access: "session", status: 204, errors: [404] },
    "POST /public/shares/info": { summary: "Describe a shared file", access: "public", body: shares.openShareSchema, errors: [404, 429] },
    "POST /public/shares/download": { summary: "Download a shared file", access: "public", body: shares.openShareSchema, errors: [403, 404, 429] },

    "GET /admin/files": { summary: "List every user's files", access: "session", query: files.listFilesSchema, response: "FilePage", errors: [403] },
    "DELETE /admin/files/{id}": { summary: "Permanently delete any file", access: "session", response: "Message", errors: [403, 404] },
    "GET /admin/users": { summary: "List all users", access: "session", query: admin.listUsersSchema, errors: [403] },
    "PATCH /admin/users/{id}/role": { summary: "Change a user's role", access: "session", body: admin.updateRoleSchema, errors: [403, 404] },
    "GET /admin/audit-logs": { summary: "Search the audit log", description: "Filter by date range, action and user.", access: "session", query: auditQuerySchema, response: "AuditLogPage", errors: [403] },

    "GET /health": { summary: "Liveness probe", access: "public" },
    "GET /health/ready": { summary: "Readiness probe", access: "public", errors: [503] },
};

const ERRORS: Record<number, string> = {
    400: "Invalid request",
    401: "Not signed in, or the token is invalid",
    403: "Not allowed",
    404: "Not found",
    409: "Conflicts with the current state",
    413: "File too large, or storage quota exceeded",
    415: "Unsupported file type",
    429: "Too many requests",
    503: "A required dependency is unavailable",
};

const TAGS: Record<string, string> = {
    auth: "Authentication", account: "Account", files: "Files", folders: "Folders",
    shares: "Sharing", public: "Sharing", admin: "Admin", health: "Operations",
};

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: object) => ({ "application/json": { schema } });
const string = { type: "string" };
const boolean = { type: "boolean" };
const uuid = { type: "string", format: "uuid" };
const dateTime = { type: "string", format: "date-time" };
const nullable = (schema: object) => ({ ...schema, nullable: true });
const object = (properties: object) => ({ type: "object", properties });
const pageOf = (key: string, name: string) =>
    object({ [key]: { type: "array", items: ref(name) }, nextCursor: nullable(string) });

function buildOperation(key: string, operation: Operation) {
    const { summary, description, access, status = 200, body, query, response, errors = [] } = operation;
    const path = key.split(" ")[1];
    const parameters: object[] = path.includes("{id}") ? [{ in: "path", name: "id", required: true, schema: uuid }] : [];
    if (query) {
        const { properties = {} } = toSchema(query) as { properties?: Record<string, object> };
        for (const [name, schema] of Object.entries(properties)) parameters.push({ in: "query", name, schema });
    }
    const failures = new Set([...(body || query ? [400] : []), ...(access === "public" ? [] : [401]), ...errors]);
    return {
        tags: [TAGS[path.split("/")[1]]],
        summary,
        description,
        parameters,
        security: {
            public: [],
            cookie: [{ refreshCookie: [] }],
            session: [{ bearerAuth: [] }],
            token: [{ bearerAuth: [] }, { personalAccessToken: [] }],
        }[access],
        requestBody:
            key === "POST /files"
                ? {
                      required: true,
                      content: {
                          "multipart/form-data": {
                              schema: {
                                  ...object({ file: { type: "string", format: "binary" }, folderId: uuid }),
                                  required: ["file"],
                              },
                          },
                      },
                  }
                : body && { required: true, content: json(toSchema(body)) },
        responses: {
            [status]: { description: "Success", content: response && json(ref(response)) },
            ...Object.fromEntries(
                [...failures].map((code) => [code, { description: ERRORS[code], content: json(ref("Error")) }])
            ),
        },
    };
}

const paths: Record<string, Record<string, object>> = {};
for (const [key, operation] of Object.entries(operations)) {
    const [method, path] = key.split(" ");
    (paths[path] ??= {})[method.toLowerCase()] = buildOperation(key, operation);
}

export const openApiDocument = {
    openapi: "3.0.3",
    info: {
        title: "CipherVault API",
        version: "2.0.0",
        description: "Encrypted file storage with envelope encryption, RBAC and audit logging.",
    },
    servers: [{ url: "/" }],
    paths,
    components: {
        securitySchemes: {
            bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT", description: "Access token from sign-in" },
            personalAccessToken: { type: "http", scheme: "bearer", description: "Personal access token (cvpat_…)" },
            refreshCookie: { type: "apiKey", in: "cookie", name: "cv_refresh" },
        },
        schemas: {
            Error: object({ code: string, message: string, details: { type: "array", items: { type: "object" } }, requestId: string }),
            Message: object({ message: string }),
            User: object({ id: uuid, email: string, name: string, role: { type: "string", enum: ["USER", "ADMIN"] }, emailVerified: boolean, mfaEnabled: boolean, isDemo: boolean, createdAt: dateTime }),
            UserResponse: object({ user: ref("User") }),
            Session: object({ user: ref("User"), tokens: object({ accessToken: string, expiresIn: { type: "integer" } }) }),
            File: object({ id: uuid, ownerId: uuid, folderId: nullable(uuid), filename: string, originalFilename: string, mimeType: string, sizeBytes: { type: "string", example: "245760" }, favorite: boolean, seal: nullable(string), deletedAt: nullable(dateTime), createdAt: dateTime, updatedAt: dateTime }),
            FileResponse: object({ file: ref("File") }),
            FilePage: pageOf("files", "File"),
            AuditLog: object({ id: string, action: string, resource: nullable(string), userId: nullable(uuid), userEmail: nullable(string), ip: nullable(string), requestId: nullable(string), createdAt: dateTime }),
            AuditLogPage: pageOf("logs", "AuditLog"),
        },
    },
};
