// Shapes returned by the CipherVault API. The authoritative definition is the
// OpenAPI document the backend serves at /openapi.json.

export type Role = "USER" | "ADMIN";

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  emailVerified: boolean;
  mfaEnabled: boolean;
  isDemo: boolean;
  createdAt: string; // ISO
}

export interface VaultFile {
  id: string;
  ownerId: string;
  folderId: string | null;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  favorite: boolean;
  /** The authentication tag in hex. Null for files from before version 2. */
  seal: string | null;
  deletedAt: string | null;
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
}

export interface StorageStats {
  usedBytes: number;
  quotaBytes: number;
  fileCount: number;
  trashedCount: number;
}

// A tagged result type so the UI can handle failure without try/catch everywhere.
export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ApiError };

export interface ApiError {
  code: string; // machine-readable, e.g. "invalid_credentials"
  message: string; // human-readable, safe to show
  status: number;
}

/** Signing in either succeeds or asks for a second factor. */
export type LoginResult = { user: User } | { mfaToken: string };

export interface DeviceSession {
  id: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
  lastUsedAt: string;
  current: boolean;
}

export type TokenScope = "files:read" | "files:write";

export interface AccessToken {
  id: string;
  name: string;
  hint: string;
  scopes: TokenScope[];
  expiresAt: string;
  lastUsedAt: string | null;
  createdAt: string;
}

export interface ShareOptions {
  expiresInHours: number;
  password?: string;
  maxDownloads?: number;
}

export interface ShareLink {
  id: string;
  fileId: string;
  originalFilename: string;
  seal: string | null;
  hasPassword: boolean;
  expiresAt: string;
  maxDownloads: number | null;
  downloadCount: number;
}

export type SharedFileInfo =
  | { requiresPassword: true; expiresAt: string }
  | {
      requiresPassword: false;
      expiresAt: string;
      originalFilename: string;
      mimeType: string;
      sizeBytes: string;
      seal: string | null;
    };

export interface AuditLog {
  id: string;
  action: string;
  resource: string | null;
  userEmail: string | null;
  ip: string | null;
  createdAt: string;
}

export interface AuditFilter {
  action?: string;
  userId?: string;
  from?: string;
  to?: string;
  cursor?: string;
}

export interface AuditPage {
  logs: AuditLog[];
  nextCursor: string | null;
}

// --- admin (only meaningful when the caller's own role is "ADMIN") ---
export interface AdminUser {
  id: string;
  email: string;
  role: Role;
  createdAt: string;
}

export type AdminFile = VaultFile;
