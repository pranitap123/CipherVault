import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../api";
import { Button, Field, useToast } from "../components/ui";
import { Wordmark } from "../components/Wordmark";
import { useSlow } from "../lib/useSlow";

/** Emailed links carry their token in the fragment, which is never sent to a server. */
const tokenFromHash = (hash: string) => new URLSearchParams(hash.slice(1)).get("token") ?? "";

function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="mx-auto min-h-screen max-w-6xl px-5 sm:px-8">
      <header className="py-6">
        <Link to="/" className="focusable inline-block rounded-sm" aria-label="CipherVault home"><Wordmark /></Link>
      </header>
      <main className="mx-auto max-w-sm pb-16 pt-10 sm:pt-20">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mb-8 mt-2 text-ink-muted">{subtitle}</p>
        {children}
      </main>
    </div>
  );
}

export function LoginPage() {
  const { login, loginMfa, sessionExpired } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const slow = useSlow(loading);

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
            className="link self-center text-sm"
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
          <Link to="/forgot-password" className="link text-sm">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" loading={loading}>Sign in</Button>
        {slow && <p className="text-sm text-ink-muted" role="status">The server is waking up. This can take up to a minute.</p>}
        <p className="text-center text-sm text-ink-muted">
          New here?{" "}
          <Link to="/register" className="link">Create an account</Link>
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
    <AuthLayout title="Create your vault" subtitle="Free, with 5 GB of space. Only an email address is needed.">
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
          <Link to="/login" className="link">Sign in</Link>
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
            <Link to="/login" className="link">Back to sign in</Link>
          </div>
        </div>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <Field label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" loading={loading}>Send reset link</Button>
          <Link to="/login" className="link self-center text-sm">Back to sign in</Link>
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
    <AuthLayout title="Choose a new password" subtitle="You'll be signed out everywhere else.">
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
    <AuthLayout title="Verify your email" subtitle="This confirms the address belongs to you.">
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
