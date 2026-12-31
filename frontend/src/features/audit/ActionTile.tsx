import { SHAPES } from "../../components/seal/tiles";

const FILES = ["#b5dcc4", "#1b7050"], SHARING = ["#f3b83a", "#12291e"], ACCESS = ["#2f49b5", "#f5f0e1"],
  SECURITY = ["#f3bccb", "#2f49b5"], ADMIN = ["#12291e", "#f3b83a"], WARNING = ["#f0653a", "#f5f0e1"];

const WARNINGS = new Set(["USER_LOGIN_FAILED", "REFRESH_TOKEN_REUSE", "FILE_PURGE", "ADMIN_FILE_DELETE", "MFA_DISABLE"]);

/** Colour shows the kind of action and shape sets it apart from its neighbours. The label always says the same in words. */
function lookOf(action: string): [colours: string[], shape: number] {
  if (WARNINGS.has(action)) return [WARNING, 4];
  if (action.startsWith("ADMIN_")) return [ADMIN, 14];
  if (action.startsWith("SHARE_")) return [SHARING, 15];
  if (action.startsWith("FILE_")) return [FILES, action === "FILE_UPLOAD" ? 10 : action === "FILE_DELETE" ? 9 : 8];
  if (/^(USER_|SESSION_)/.test(action)) return [ACCESS, action === "USER_LOGOUT" || action === "SESSION_REVOKE" ? 11 : 0];
  return [SECURITY, 13];
}

export function ActionTile({ action }: { action: string }) {
  const [[back, front], shape] = lookOf(action);
  return (
    <svg viewBox="0 0 10 10" className="h-9 w-9 shrink-0 rounded-sm" aria-hidden>
      <rect width="10" height="10" fill={back} />
      <path d={SHAPES[shape]} fill={front} />
    </svg>
  );
}
