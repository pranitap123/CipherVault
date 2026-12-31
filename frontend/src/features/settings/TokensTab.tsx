import { useState } from "react";
import { api } from "../../api";
import type { TokenScope } from "../../types";
import { Button, CopyField, Dialog, Field, Select, useToast } from "../../components/ui";
import { formatDate } from "../../lib/format";
import { useLoad } from "../../lib/useLoad";
import { ListCard } from "./ListCard";

const SCOPES: { id: TokenScope; label: string }[] = [
  { id: "files:read", label: "Read — list and download files" },
  { id: "files:write", label: "Write — upload, change and delete files" },
];

export function TokensTab() {
  const { push } = useToast();
  const { data, error, reload } = useLoad(api.listTokens);
  const [creating, setCreating] = useState(false);

  const revoke = async (id: string) => {
    const res = await api.revokeToken(id);
    push(res.ok ? { kind: "ok", text: "Token revoked." } : { kind: "error", text: res.error.message });
    await reload();
  };

  return (
    <>
      <ListCard
        title="Access tokens"
        description="For scripts and tools that use the API on your behalf."
        items={data}
        error={error}
        empty="No access tokens."
        action={<Button variant="subtle" onClick={() => setCreating(true)}>New token</Button>}
      >
        {(token) => (
          <>
            <div className="min-w-0">
              <p className="truncate">{token.name} <span className="font-mono text-xs text-ink-faint">{token.hint}…</span></p>
              <p className="text-xs text-ink-faint">
                {token.scopes.join(", ")} · expires {formatDate(token.expiresAt)} ·{" "}
                {token.lastUsedAt ? `last used ${formatDate(token.lastUsedAt)}` : "never used"}
              </p>
            </div>
            <Button variant="ghost" onClick={() => revoke(token.id)}>Revoke</Button>
          </>
        )}
      </ListCard>
      {creating && <NewTokenDialog onClose={() => { setCreating(false); void reload(); }} />}
    </>
  );
}

function NewTokenDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<TokenScope[]>(["files:read"]);
  const [days, setDays] = useState("30");
  const [value, setValue] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const create = async () => {
    setError(null);
    setLoading(true);
    const res = await api.createToken(name, scopes, Number(days));
    setLoading(false);
    if (res.ok) setValue(res.data);
    else setError(res.error.message);
  };

  if (value) {
    return (
      <Dialog title="Copy your token" onClose={onClose}>
        <CopyField label="Token" value={value} />
        <p className="my-4 text-sm text-ink-muted">Copy it now; it can't be shown again.</p>
        <Button onClick={onClose}>Done</Button>
      </Dialog>
    );
  }
  return (
    <Dialog title="New access token" onClose={onClose}>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void create(); }}>
        <Field label="Name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="Backup script" />
        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1.5 font-medium text-ink-muted">Permissions</legend>
          {SCOPES.map(({ id, label }) => (
            <label key={id} className="flex items-center gap-2">
              <input
                type="checkbox"
                className="accent-accent"
                checked={scopes.includes(id)}
                onChange={(e) => setScopes((prev) => (e.target.checked ? [...prev, id] : prev.filter((s) => s !== id)))}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <Select label="Expires after" value={days} onChange={(e) => setDays(e.target.value)}>
          <option value="7">7 days</option>
          <option value="30">30 days</option>
          <option value="90">90 days</option>
          <option value="365">1 year</option>
        </Select>
        {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={loading} disabled={scopes.length === 0}>Create token</Button>
        </div>
      </form>
    </Dialog>
  );
}
