import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../api";
import { Button, Field, useToast } from "../components/ui";
import { VaultDoor } from "../features/auth/VaultDoor";

/** Emailed links carry their token in the fragment, which is never sent to a server. */
const tokenFromHash = (hash: string) => new URLSearchParams(hash.slice(1)).get("token") ?? "";

function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="admin-zone grid min-h-screen lg:grid-cols-2">
      {/* Left: form */}
      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2">
            <div className="grid h-9 w-9 place-items-center rounded-lg bg-accent text-white">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 2 4 6v6c0 5 3.5 7.5 8 10 4.5-2.5 8-5 8-10V6l-8-4Z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </div>
            <span className="text-lg font-semibold tracking-tight">CipherVault</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 mb-6 text-sm text-ink-muted">{subtitle}</p>
          {children}
        </div>
      </div>
      {/* Right: 3D vault-door hero */}
      <div
        className="relative hidden items-center justify-center overflow-hidden p-12 lg:flex"
        style={{ background: "radial-gradient(120% 120% at 50% 0%, var(--graphite) 0%, var(--obsidian) 70%)" }}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage:
              "linear-gradient(var(--brass) 1px, transparent 1px), linear-gradient(90deg, var(--brass) 1px, transparent 1px)",
            backgroundSize: "32px 32px",
          }}
        />
        <div className="relative flex flex-col items-center gap-8">
          <VaultDoor />
          <div className="max-w-xs text-center">
            <div className="mb-4 inline-flex rounded-full px-3 py-1 font-mono text-xs" style={{ background: "var(--steel)", color: "var(--brass-glow)" }}>
              AES-256 · encrypted at rest
            </div>
            <p className="text-lg font-medium leading-snug" style={{ color: "var(--mist)" }}>
              Every file is encrypted with its own key before it touches disk.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login, loginMfa, sessionExpired } = useAuth();
  const navigate = useNavigate();
  // The landing page's demo buttons pass credentials this way, not in the URL.
  const demo = useLocation().state as { email?: string; password?: string } | null;
  const [email, setEmail] = useState(demo?.email ?? "");
  const [password, setPassword] = useState(demo?.password ?? "");
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setError(null);
    setLoading(true);
    if (mfaToken) {
      const err = await loginMfa(mfaToken, code);
      setLoading(false);
      if (err) setError(err);
      else navigate("/app");
      return;
    }
    const outcome = await login(email, password);
    setLoading(false);
    if ("error" in outcome) setError(outcome.error);
    else if ("mfaToken" in outcome) setMfaToken(outcome.mfaToken);
    else navigate("/app");
  };

  if (mfaToken) {
    return (
      <AuthLayout title="Two-factor authentication" subtitle="Enter the code from your authenticator app, or a recovery code.">
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <Field
            label="Code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            error={error ?? undefined}
            autoComplete="one-time-code"
            autoFocus
          />
          <Button type="submit" loading={loading}>Verify</Button>
          <button
            type="button"
            className="focusable text-center text-sm text-accent hover:text-accent-hover"
            onClick={() => { setMfaToken(null); setCode(""); setError(null); }}
          >
            Back to sign in
          </button>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle={sessionExpired ? "Your session ended. Sign in again to continue." : "Sign in to your vault."}
    >
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Field label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        <Field
          label="Password"
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={error ?? undefined}
          autoComplete="current-password"
        />
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-xs text-accent hover:text-accent-hover">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" loading={loading}>Sign in</Button>
        <p className="text-center text-sm text-ink-muted">
          New here?{" "}
          <Link to="/register" className="text-accent hover:text-accent-hover">Create an account</Link>
        </p>
      </form>
    </AuthLayout>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setError(null);
    setLoading(true);
    const err = await register(name, email, password);
    setLoading(false);
    if (err) setError(err);
    else navigate("/app");
  };

  return (
    <AuthLayout title="Create your vault" subtitle="Start storing files with encryption at rest.">
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        <Field label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        <Field
          label="Password"
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={error ?? undefined}
          hint="At least 8 characters."
          autoComplete="new-password"
        />
        <Button type="submit" loading={loading}>Create account</Button>
        <p className="text-center text-sm text-ink-muted">
          Already have an account?{" "}
          <Link to="/login" className="text-accent hover:text-accent-hover">Sign in</Link>
        </p>
      </form>
    </AuthLayout>
  );
}

export function ForgotPasswordPage() {
  const { push } = useToast();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setLoading(true);
    const res = await api.requestPasswordReset(email);
    setLoading(false);
    if (res.ok) setSent(true);
    else push({ kind: "error", text: res.error.message });
  };

  return (
    <AuthLayout title="Reset password" subtitle="We'll email you a reset link.">
      {sent ? (
        <div className="card p-5 text-sm text-ink-muted">
          If an account exists for <span className="text-ink">{email}</span>, a reset link is on its way.
          <div className="mt-4">
            <Link to="/login" className="text-accent hover:text-accent-hover">Back to sign in</Link>
          </div>
        </div>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <Field label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" loading={loading}>Send reset link</Button>
          <Link to="/login" className="text-center text-sm text-accent hover:text-accent-hover">Back to sign in</Link>
        </form>
      )}
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const { push } = useToast();
  const token = tokenFromHash(useLocation().hash);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setError(null);
    setLoading(true);
    const res = await api.resetPassword(token, password);
    setLoading(false);
    if (res.ok) {
      push({ kind: "ok", text: "Password updated. Sign in with your new password." });
      navigate("/login");
    } else setError(res.error.message);
  };

  return (
    <AuthLayout title="Choose a new password" subtitle="Make it strong and unique.">
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {!token && (
          <div className="card border-warn/40 p-3 text-xs text-warn">
            This link is missing its token. Request a new reset email.
          </div>
        )}
        <Field
          label="New password"
          type="password"
          required
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={error ?? undefined}
          hint="At least 8 characters."
        />
        <Button type="submit" loading={loading} disabled={!token}>Update password</Button>
      </form>
    </AuthLayout>
  );
}

// Module scope, because the token works once and StrictMode runs effects twice.
let verification: { token: string; result: ReturnType<typeof api.verifyEmail> } | null = null;

export function VerifyEmailPage() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const token = tokenFromHash(useLocation().hash);
  const [status, setStatus] = useState<"verifying" | "done" | "error">(token ? "verifying" : "error");

  useEffect(() => {
    if (!token) return;
    if (verification?.token !== token) verification = { token, result: api.verifyEmail(token) };
    void verification.result.then((res) => setStatus(res.ok ? "done" : "error"));
  }, [token]);

  const proceed = async () => {
    if (user) await refreshUser();
    navigate(user ? "/app" : "/login");
  };

  return (
    <AuthLayout title="Verify your email" subtitle="Confirm your address to secure your vault.">
      <div className="card p-5 text-sm text-ink-muted">
        {status === "verifying" && <p>Checking your link…</p>}
        {status === "done" && <p className="text-ok">Your email is verified.</p>}
        {status === "error" && (
          <p className="text-danger">
            This verification link is invalid or has expired. Sign in to request a new one.
          </p>
        )}
        {status !== "verifying" && (
          <Button className="mt-4" onClick={proceed}>{user ? "Go to dashboard" : "Sign in"}</Button>
        )}
      </div>
    </AuthLayout>
  );
}
