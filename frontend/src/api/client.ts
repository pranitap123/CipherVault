import type {
  AccessToken,
  AdminFile,
  AdminUser,
  ApiResult,
  AuditFilter,
  AuditPage,
  DeviceSession,
  Folder,
  LoginResult,
  Role,
  SharedFileInfo,
  ShareLink,
  ShareOptions,
  StorageStats,
  TokenScope,
  User,
  VaultFile,
} from "../types";

type Result<T> = Promise<ApiResult<T>>;

/** Everything the UI needs from the backend. Components depend only on this. */
export interface CipherVaultApi {
  // --- auth ---
  login(email: string, password: string): Result<LoginResult>;
  loginMfa(mfaToken: string, code: string): Result<{ user: User }>;
  register(name: string, email: string, password: string): Result<{ user: User }>;
  /** Restores the session from the refresh cookie, if there is one. */
  restore(): Result<{ user: User }>;
  logout(): Result<null>;
  me(): Result<User>;
  requestPasswordReset(email: string): Result<null>;
  resetPassword(token: string, password: string): Result<null>;
  verifyEmail(token: string): Result<null>;
  resendVerification(): Result<null>;

  // --- files ---
  listFiles(options?: { trashed?: boolean }): Result<VaultFile[]>;
  uploadFile(file: File, folderId: string | null, onProgress?: (fraction: number) => void): Result<VaultFile>;
  updateFile(
    id: string,
    patch: Partial<Pick<VaultFile, "favorite" | "folderId" | "originalFilename">>
  ): Result<VaultFile>;
  /** Moves a file to the trash, or removes it for good if it's already there. */
  deleteFile(id: string): Result<null>;
  restoreFile(id: string): Result<null>;
  emptyTrash(): Result<null>;
  downloadFile(id: string): Result<Blob>;
  storageStats(): Result<StorageStats>;

  listFolders(): Result<Folder[]>;
  createFolder(name: string, parentId: string | null): Result<Folder>;
  renameFolder(id: string, name: string): Result<Folder>;
  deleteFolder(id: string): Result<null>;

  // --- sharing ---
  createShare(fileId: string, options: ShareOptions): Result<string>;
  listShares(): Result<ShareLink[]>;
  revokeShare(id: string): Result<null>;
  sharedFileInfo(token: string): Result<SharedFileInfo>;
  downloadSharedFile(token: string, password?: string): Result<{ blob: Blob; filename: string }>;

  // --- account ---
  updateProfile(patch: { name: string }): Result<User>;
  changePassword(currentPassword: string, newPassword: string): Result<null>;
  listSessions(): Result<DeviceSession[]>;
  revokeSession(id: string): Result<null>;
  revokeOtherSessions(): Result<null>;
  setupMfa(): Result<{ secret: string; otpauthUri: string }>;
  enableMfa(code: string): Result<string[]>;
  disableMfa(password: string, code: string): Result<null>;
  listTokens(): Result<AccessToken[]>;
  createToken(name: string, scopes: TokenScope[], expiresInDays: number): Result<string>;
  revokeToken(id: string): Result<null>;
  myActivity(filter: AuditFilter): Result<AuditPage>;

  // --- admin (enforced by the server: these fail with 403 for anyone else,
  // whatever the UI shows) ---
  listAllUsers(): Result<AdminUser[]>;
  listAllFiles(): Result<AdminFile[]>;
  updateUserRole(userId: string, role: Role): Result<AdminUser>;
  deleteAnyFile(fileId: string): Result<null>;
  auditLogs(filter: AuditFilter): Result<AuditPage>;
}
