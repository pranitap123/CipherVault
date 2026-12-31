import { useState } from "react";
import { api } from "../../api";
import { Button, CopyField, Field, useToast } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";

type Step =
  | { name: "idle" }
  | { name: "scan"; secret: string; qr: string }
  | { name: "codes"; codes: string[] }
  | { name: "disable" };

export function MfaCard() {
  const { user, refreshUser } = useAuth();
  const { push } = useToast();
  const [step, setStep] = useState<Step>({ name: "idle" });
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const go = (next: Step) => {
    setStep(next);
    setCode("");
    setPassword("");
    setError(null);
  };

  const run = async (task: () => Promise<string | null>) => {
    setError(null);
    setLoading(true);
    const message = await task();
    setLoading(false);
    if (message) setError(message);
  };

  const begin = () =>
    run(async () => {
      const res = await api.setupMfa();
      if (!res.ok) return res.error.message;
      const { toDataURL } = await import("qrcode");
      go({ name: "scan", secret: res.data.secret, qr: await toDataURL(res.data.otpauthUri, { width: 192 }) });
      return null;
    });

  const enable = () =>
    run(async () => {
      const res = await api.enableMfa(code);
      if (!res.ok) return res.error.message;
      go({ name: "codes", codes: res.data });
      await refreshUser();
      return null;
    });

  const disable = () =>
    run(async () => {
      const res = await api.disableMfa(password, code);
      if (!res.ok) return res.error.message;
      go({ name: "idle" });
      push({ kind: "ok", text: "Two-factor authentication is off." });
      await refreshUser();
      return null;
    });

  const codeField = (
    <Field
      label="Code"
      required
      autoComplete="one-time-code"
      value={code}
      onChange={(e) => setCode(e.target.value)}
      error={error ?? undefined}
    />
  );

  return (
    <div className="card max-w-lg p-6">
      <h2 className="text-sm font-semibold text-ink">Two-factor authentication</h2>

      {step.name === "idle" && (
        <>
          <p className="mb-4 mt-1 text-sm text-ink-muted">
            {user?.mfaEnabled
              ? "On. You need a code from your authenticator app to sign in."
              : "Off. Add an authenticator app so a stolen password isn't enough to sign in."}
          </p>
          {error && <p className="mb-4 text-sm text-danger" role="alert">{error}</p>}
          {user?.mfaEnabled ? (
            <Button variant="subtle" onClick={() => go({ name: "disable" })}>Turn off…</Button>
          ) : (
            <Button onClick={begin} loading={loading}>Set up</Button>
          )}
        </>
      )}

      {step.name === "scan" && (
        <form className="mt-4 flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void enable(); }}>
          <p className="text-sm text-ink-muted">Scan this with your authenticator app, then enter the code it shows.</p>
          <img src={step.qr} width={192} height={192} alt="QR code for your authenticator app" className="rounded-lg" />
          <CopyField label="Or enter this key by hand" value={step.secret} />
          {codeField}
          <div className="flex gap-2">
            <Button type="submit" loading={loading}>Turn on</Button>
            <Button type="button" variant="ghost" onClick={() => go({ name: "idle" })}>Cancel</Button>
          </div>
        </form>
      )}

      {step.name === "codes" && (
        <div className="mt-4 flex flex-col gap-4">
          <p className="text-sm text-ink-muted">
            Two-factor authentication is on. Save these recovery codes somewhere safe: each one signs you in once if you
            lose your phone, and they won't be shown again.
          </p>
          <pre className="rounded-lg bg-base-850 p-4 font-mono text-xs leading-6">{step.codes.join("\n")}</pre>
          <CopyField label="All codes" value={step.codes.join(" ")} />
          <Button onClick={() => go({ name: "idle" })}>I've saved them</Button>
        </div>
      )}

      {step.name === "disable" && (
        <form className="mt-4 flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void disable(); }}>
          <Field label="Password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          {codeField}
          <div className="flex gap-2">
            <Button type="submit" variant="danger" loading={loading}>Turn off</Button>
            <Button type="button" variant="ghost" onClick={() => go({ name: "idle" })}>Cancel</Button>
          </div>
        </form>
      )}
    </div>
  );
}
