import { useState } from "react";
import { api } from "../../api";
import { Button, useToast } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";

export function VerifyEmailBanner() {
  const { user } = useAuth();
  const { push } = useToast();
  const [sending, setSending] = useState(false);
  if (!user || user.emailVerified) return null;

  const resend = async () => {
    setSending(true);
    const res = await api.resendVerification();
    setSending(false);
    push(res.ok ? { kind: "ok", text: "Verification email sent." } : { kind: "error", text: res.error.message });
  };

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warn/40 bg-warn/5 px-4 py-3 text-sm">
      <span>Verify your email address using the link sent to {user.email}.</span>
      <Button variant="subtle" onClick={resend} loading={sending}>Resend email</Button>
    </div>
  );
}
