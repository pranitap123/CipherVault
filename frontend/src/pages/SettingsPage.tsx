import { useState } from "react";
import { useLocation } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import { Button, Field, useToast } from "../components/ui";
import { AuditPanel } from "../features/audit/AuditPanel";
import { MfaCard } from "../features/settings/MfaCard";
import { SessionsTab } from "../features/settings/SessionsTab";
import { SharesTab } from "../features/settings/SharesTab";
import { TokensTab } from "../features/settings/TokensTab";

const TABS = {
  profile: { label: "Profile", Content: ProfileTab },
  security: { label: "Security", Content: SecurityTab },
  devices: { label: "Devices", Content: SessionsTab },
  shares: { label: "Shared links", Content: SharesTab },
  tokens: { label: "Access tokens", Content: TokensTab },
  activity: { label: "Activity", Content: ActivityTab },
};
type Tab = keyof typeof TABS;

export function SettingsPage() {
  const { user } = useAuth();
  const linked = (useLocation().state as { tab?: Tab } | null)?.tab;
  const [tab, setTab] = useState<Tab>(linked ?? "profile");
  const { Content } = TABS[tab];

  return (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
      {user?.isDemo && (
        <p className="mt-4 rounded border border-line bg-surface px-4 py-3 text-sm text-ink-muted">
          This is a shared demo account, so its profile, password, devices and tokens can't be changed. Create your own
          account to try those.
        </p>
      )}
      <div className="mt-6 flex flex-col gap-6 md:flex-row">
        <nav className="shrink-0 md:w-40" aria-label="Settings">
          <ul className="flex gap-1 overflow-x-auto md:flex-col">
            {(Object.keys(TABS) as Tab[]).map((id) => (
              <li key={id} className="shrink-0">
                <button
                  onClick={() => setTab(id)}
                  aria-current={tab === id ? "page" : undefined}
                  className={`focusable w-full rounded px-3 py-2 text-left text-sm ${
                    tab === id ? "bg-accent-soft text-accent" : "text-ink-muted hover:bg-subtle"
                  }`}
                >
                  {TABS[id].label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 flex-1"><Content /></div>
      </div>
    </div>
  );
}

function ProfileTab() {
  const { user, refreshUser } = useAuth();
  const { push } = useToast();
  const [name, setName] = useState(user?.name ?? "");
  const [loading, setLoading] = useState(false);

  const save = async () => {
    setLoading(true);
    const res = await api.updateProfile({ name });
    if (res.ok) await refreshUser();
    setLoading(false);
    push(res.ok ? { kind: "ok", text: "Profile saved." } : { kind: "error", text: res.error.message });
  };

  return (
    <div className="card max-w-lg p-6">
      <h2 className="mb-4 text-lg font-semibold">Profile</h2>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Field label="Name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        <Field label="Email" value={user?.email ?? ""} disabled />
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${user?.emailVerified ? "bg-ok" : "bg-warn"}`} />
          <span className="text-xs text-ink-muted">
            {user?.emailVerified ? "Email verified" : "Email not verified"}
          </span>
        </div>
        <div><Button type="submit" loading={loading}>Save changes</Button></div>
      </form>
    </div>
  );
}

function SecurityTab() {
  return (
    <div className="flex flex-col gap-6">
      <PasswordCard />
      <MfaCard />
    </div>
  );
}

function PasswordCard() {
  const { push } = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const save = async () => {
    setError(null);
    setLoading(true);
    const res = await api.changePassword(current, next);
    setLoading(false);
    if (res.ok) {
      push({ kind: "ok", text: "Password changed. Other devices were signed out." });
      setCurrent(""); setNext("");
    } else setError(res.error.message);
  };

  return (
    <div className="card max-w-lg p-6">
      <h2 className="mb-4 text-lg font-semibold">Change password</h2>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Field label="Current password" type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
        <Field label="New password" type="password" required value={next} onChange={(e) => setNext(e.target.value)} error={error ?? undefined} hint="At least 8 characters." autoComplete="new-password" />
        <div><Button type="submit" loading={loading}>Update password</Button></div>
      </form>
    </div>
  );
}

function ActivityTab() {
  return (
    <div className="card p-6">
      <h2 className="mb-4 text-lg font-semibold">Account activity</h2>
      <AuditPanel load={api.myActivity} />
    </div>
  );
}
