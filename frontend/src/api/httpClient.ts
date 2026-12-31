import axios, { type AxiosResponse, type InternalAxiosRequestConfig } from "axios";
import type { CipherVaultApi } from "./client";
import type { ApiError, ApiResult, AuditFilter, VaultFile } from "../types";
import {
  API_URL,
  authHttp,
  getAccessToken,
  refreshSession,
  setAccessToken,
  type SessionResponse,
} from "./session";

const http = axios.create({ baseURL: API_URL });

http.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Access tokens are short-lived: on a 401, refresh once and retry.
http.interceptors.response.use(undefined, async (error) => {
  const config = error.config as (InternalAxiosRequestConfig & { retried?: boolean }) | undefined;
  if (error.response?.status !== 401 || !config || config.retried || !getAccessToken()) throw error;
  config.retried = true;
  await refreshSession();
  return http(config);
});

async function toApiError(error: unknown): Promise<ApiError> {
  if (!axios.isAxiosError(error)) {
    return { code: "unknown_error", message: "Something went wrong", status: 0 };
  }
  if (!error.response) {
    return { code: "network_error", message: "Can't reach the server. Check your connection.", status: 0 };
  }
  let body = error.response.data;
  // Failed downloads arrive as a blob, like the file would have.
  if (body instanceof Blob) body = await body.text().then(JSON.parse).catch(() => null);
  return {
    code: body?.code ?? "api_error",
    message: body?.message ?? "Something went wrong",
    status: error.response.status,
  };
}

async function call<T, R>(
  request: () => Promise<AxiosResponse<T>>,
  pick: (data: T, response: AxiosResponse<T>) => R
): Promise<ApiResult<R>> {
  try {
    const response = await request();
    return { ok: true, data: pick(response.data, response) };
  } catch (error) {
    return { ok: false, error: await toApiError(error) };
  }
}

const nothing = () => null;

// Sizes are 64-bit on the server, so they travel as strings.
type FileResponse = Omit<VaultFile, "sizeBytes"> & { sizeBytes: string };
const toFile = (file: FileResponse): VaultFile => ({ ...file, sizeBytes: Number(file.sizeBytes) });

/** Follows nextCursor until every page is loaded. */
async function listAll<T>(url: string, key: string, params: object = {}): Promise<ApiResult<T[]>> {
  const items: T[] = [];
  let cursor: string | undefined;
  do {
    const page = await call(
      () => http.get<Record<string, unknown>>(url, { params: { ...params, limit: 100, cursor } }),
      (data) => data
    );
    if (!page.ok) return page;
    items.push(...(page.data[key] as T[]));
    cursor = (page.data.nextCursor as string | null) ?? undefined;
  } while (cursor);
  return { ok: true, data: items };
}

async function listFiles(url: string, params?: object): Promise<ApiResult<VaultFile[]>> {
  const result = await listAll<FileResponse>(url, "files", params);
  return result.ok ? { ok: true, data: result.data.map(toFile) } : result;
}

const startSession = (session: SessionResponse) => {
  setAccessToken(session.tokens.accessToken);
  return { user: session.user };
};

const auditParams = (filter: AuditFilter) => ({ params: { ...filter, limit: 25 } });

function filenameFrom(response: AxiosResponse): string {
  const header = String(response.headers["content-disposition"] ?? "");
  const encoded = header.match(/filename\*=UTF-8''([^;]+)/)?.[1];
  return encoded ? decodeURIComponent(encoded) : (header.match(/filename="?([^";]+)/)?.[1] ?? "download");
}

export const httpClient: CipherVaultApi = {
  // --- auth ---
  login: (email, password) =>
    call(
      () => authHttp.post<SessionResponse | { mfaToken: string }>("/login", { email, password }),
      (data) => ("mfaToken" in data ? { mfaToken: data.mfaToken } : startSession(data))
    ),
  loginMfa: (mfaToken, code) =>
    call(() => authHttp.post<SessionResponse>("/login/mfa", { mfaToken, code }), startSession),
  register: (name, email, password) =>
    call(() => authHttp.post<SessionResponse>("/register", { name, email, password }), startSession),
  async restore() {
    try {
      return { ok: true, data: { user: (await refreshSession()).user } };
    } catch (error) {
      return { ok: false, error: await toApiError(error) };
    }
  },
  async logout() {
    const result = await call(() => authHttp.post("/logout"), nothing);
    if (result.ok) setAccessToken(null);
    return result;
  },
  me: () => call(() => http.get("/auth/me"), (data) => data.user),
  requestPasswordReset: (email) => call(() => authHttp.post("/forgot-password", { email }), nothing),
  resetPassword: (token, password) => call(() => authHttp.post("/reset-password", { token, password }), nothing),
  verifyEmail: (token) => call(() => authHttp.post("/verify-email", { token }), nothing),
  resendVerification: () => call(() => http.post("/auth/verify-email/resend"), nothing),

  // --- files ---
  listFiles: (options = {}) => listFiles("/files", options),
  uploadFile(file, folderId, onProgress) {
    const form = new FormData();
    // Before the file, so the server has it by the time the upload finishes.
    if (folderId) form.append("folderId", folderId);
    form.append("file", file);
    return call(
      () =>
        http.post("/files", form, {
          onUploadProgress: ({ loaded, total }) => total && onProgress?.(loaded / total),
        }),
      (data) => toFile(data.file)
    );
  },
  updateFile: (id, patch) => call(() => http.patch(`/files/${id}`, patch), (data) => toFile(data.file)),
  deleteFile: (id) => call(() => http.delete(`/files/${id}`), nothing),
  restoreFile: (id) => call(() => http.post(`/files/${id}/restore`), nothing),
  emptyTrash: () => call(() => http.delete("/files/trash"), nothing),
  downloadFile: (id) => call(() => http.get<Blob>(`/files/${id}`, { responseType: "blob" }), (blob) => blob),
  storageStats: () => call(() => http.get("/files/stats"), (data) => data),

  listFolders: () => call(() => http.get("/folders"), (data) => data.folders),
  createFolder: (name, parentId) => call(() => http.post("/folders", { name, parentId }), (data) => data.folder),
  renameFolder: (id, name) => call(() => http.patch(`/folders/${id}`, { name }), (data) => data.folder),
  deleteFolder: (id) => call(() => http.delete(`/folders/${id}`), nothing),

  // --- sharing ---
  createShare: (fileId, options) => call(() => http.post(`/files/${fileId}/shares`, options), (data) => data.url),
  listShares: () => call(() => http.get("/shares"), (data) => data.shares),
  revokeShare: (id) => call(() => http.delete(`/shares/${id}`), nothing),
  sharedFileInfo: (token) => call(() => http.post("/public/shares/info", { token }), (data) => data),
  downloadSharedFile: (token, password) =>
    call(
      () => http.post<Blob>("/public/shares/download", { token, password }, { responseType: "blob" }),
      (blob, response) => ({ blob, filename: filenameFrom(response) })
    ),

  // --- account ---
  updateProfile: (patch) => call(() => http.patch("/account", patch), (data) => data.user),
  changePassword: (currentPassword, newPassword) =>
    call(() => http.post("/account/password", { currentPassword, newPassword }), nothing),
  listSessions: () => call(() => http.get("/account/sessions"), (data) => data.sessions),
  revokeSession: (id) => call(() => http.delete(`/account/sessions/${id}`), nothing),
  revokeOtherSessions: () => call(() => http.delete("/account/sessions"), nothing),
  setupMfa: () => call(() => http.post("/account/mfa/setup"), (data) => data),
  enableMfa: (code) => call(() => http.post("/account/mfa/enable", { code }), (data) => data.recoveryCodes),
  disableMfa: (password, code) => call(() => http.post("/account/mfa/disable", { password, code }), nothing),
  listTokens: () => call(() => http.get("/account/tokens"), (data) => data.tokens),
  createToken: (name, scopes, expiresInDays) =>
    call(() => http.post("/account/tokens", { name, scopes, expiresInDays }), (data) => data.value),
  revokeToken: (id) => call(() => http.delete(`/account/tokens/${id}`), nothing),
  myActivity: (filter) => call(() => http.get("/account/activity", auditParams(filter)), (data) => data),

  // --- admin ---
  listAllUsers: () => listAll("/admin/users", "users"),
  listAllFiles: () => listFiles("/admin/files"),
  updateUserRole: (userId, role) =>
    call(() => http.patch(`/admin/users/${userId}/role`, { role }), (data) => data.user),
  deleteAnyFile: (fileId) => call(() => http.delete(`/admin/files/${fileId}`), nothing),
  auditLogs: (filter) => call(() => http.get("/admin/audit-logs", auditParams(filter)), (data) => data),
};
