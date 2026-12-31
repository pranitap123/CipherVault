export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const val = bytes / Math.pow(1024, i);
  return `${val.toFixed(val < 10 && i > 0 ? 1 : 0)} ${units[i]}`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric", month: "short", day: "numeric",
  });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/** "in 23 hours", "in 30 days". */
export function formatFromNow(iso: string): string {
  const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
  const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  if (Math.abs(minutes) < 48 * 60) return relative.format(Math.round(minutes / 60), "hour");
  return relative.format(Math.round(minutes / 1440), "day");
}

export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { timeStyle: "short" });
}

export function fileKind(mime: string): string {
  if (mime.startsWith("image/")) return "Image";
  if (mime === "application/pdf") return "PDF";
  if (mime.startsWith("text/")) return "Text";
  return "File";
}

const ACTION_LABELS: Record<string, string> = {
  USER_REGISTER: "Created account",
  USER_LOGIN: "Signed in",
  USER_LOGIN_FAILED: "Failed sign-in",
  USER_LOGOUT: "Signed out",
  SESSION_REVOKE: "Signed out a device",
  REFRESH_TOKEN_REUSE: "Blocked a reused session",
  EMAIL_VERIFIED: "Verified email",
  PASSWORD_CHANGE: "Changed password",
  PASSWORD_RESET: "Reset password",
  MFA_ENABLE: "Turned on two-factor",
  MFA_DISABLE: "Turned off two-factor",
  MFA_RECOVERY_CODE_USED: "Used a recovery code",
  ACCESS_TOKEN_CREATE: "Created access token",
  ACCESS_TOKEN_REVOKE: "Revoked access token",
  FILE_UPLOAD: "Uploaded",
  FILE_DOWNLOAD: "Opened",
  FILE_DELETE: "Moved to trash",
  FILE_RESTORE: "Restored",
  FILE_PURGE: "Deleted for good",
  SHARE_CREATE: "Shared",
  SHARE_REVOKE: "Stopped sharing",
  SHARE_DOWNLOAD: "Downloaded through a link",
  ADMIN_VIEW_ALL_FILES: "Viewed all files",
  ADMIN_FILE_DELETE: "Deleted someone's file",
  ADMIN_VIEW_ALL_USERS: "Viewed all members",
  ADMIN_ROLE_UPDATE: "Changed a role",
  ADMIN_VIEW_AUDIT_LOG: "Viewed the audit log",
};
export const AUDIT_ACTIONS = Object.keys(ACTION_LABELS);
export const formatAction = (action: string) => ACTION_LABELS[action] ?? action;

/** Turns a user agent into something a person can recognise. */
export function describeDevice(userAgent: string | null): string {
  if (!userAgent) return "Unknown device";
  const browser = [["Edg/", "Edge"], ["OPR/", "Opera"], ["Firefox/", "Firefox"], ["Chrome/", "Chrome"], ["Safari/", "Safari"]]
    .find(([token]) => userAgent.includes(token))?.[1];
  const system = [["iPhone", "iPhone"], ["iPad", "iPad"], ["Android", "Android"], ["Windows", "Windows"], ["Mac OS", "macOS"], ["Linux", "Linux"]]
    .find(([token]) => userAgent.includes(token))?.[1];
  return browser ? `${browser}${system ? ` on ${system}` : ""}` : userAgent.slice(0, 60);
}
