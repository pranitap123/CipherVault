import { useState } from "react";
import { api } from "../../api";
import { API_URL } from "../../api/session";
import type { TokenScope } from "../../types";
import { Button, CopyField, Dialog, Field, Select, useToast } from "../../components/ui";
import { formatDate, formatFromNow } from "../../lib/format";
import { useLoad } from "../../lib/useLoad";
import { ListSection, ON_BAND } from "./ListSection";

const SCOPES: { id: TokenScope; label: string }[] = [
  { id: "files:read", label: "Read: list and download files" },
  { id: "files:write", label: "Write: upload, change and delete files" },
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
      <ListSection
        look="pink"
        title="Access tokens"
        description="Let your own scripts work with your files, without your password."
        items={data}
        error={error}
        empty="No access tokens."
        action={<Button className={ON_BAND} onClick={() => setCreating(true)}>New token</Button>}
      >
        {(tokens) => (
          <ul className="divide-y divide-line border-y border-line">
            {tokens.map((token) => (
              <li key={token.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 py-5">
                <div className="min-w-0">
                  <h3 className="truncate text-lg font-semibold">{token.name}</h3>
                  <p className="mt-0.5 text-[15px] text-ink-muted">
                    <span className="font-mono text-sm">{token.hint}…</span>, {describeScopes(token.scopes)}
                  </p>
                  <p className="text-sm text-ink-faint">
                    Expires {formatFromNow(token.expiresAt)}, {token.lastUsedAt ? `last used ${formatDate(token.lastUsedAt)}` : "never used"}
                  </p>
                </div>
                <Button variant="subtle" onClick={() => revoke(token.id)}>Revoke</Button>
              </li>
            ))}
          </ul>
        )}
      </ListSection>
      <Examples />
      {creating && <NewTokenDialog onClose={() => { setCreating(false); void reload(); }} />}
    </>
  );
}

const describeScopes = (scopes: TokenScope[]) =>
  [scopes.includes("files:read") && "can read", scopes.includes("files:write") && "can write"].filter(Boolean).join(" and ");

const EXAMPLES = [
  { title: "List your files", command: `curl ${API_URL}/files \\\n  -H "Authorization: Bearer $CIPHERVAULT_TOKEN"` },
  { title: "Upload one (needs write permission)", command: `curl ${API_URL}/files \\\n  -H "Authorization: Bearer $CIPHERVAULT_TOKEN" \\\n  -F "file=@report.pdf"` },
];

function Examples() {
  const { push } = useToast();
  const copy = (text: string) =>
    navigator.clipboard.writeText(text).then(
      () => push({ kind: "ok", text: "Copied." }),
      () => push({ kind: "error", text: "Couldn't copy. Select the text instead." })
    );
  return (
    <section className="mt-8 rounded-md bg-cipher p-6 text-cipher-ink sm:p-8">
      <h2 className="display text-2xl">Use one from a script</h2>
      <p className="mt-2 text-cipher-muted">
        Keep the token in an environment variable, not in your code.{" "}
        <a href={`${API_URL}/api-docs`} className="focusable rounded-sm text-cipher-ink underline underline-offset-4">API documentation</a>
      </p>
      {EXAMPLES.map(({ title, command }) => (
        <div key={title} className="mt-6">
          <div className="flex items-center justify-between gap-4">
            <h3 className="font-medium">{title}</h3>
            <button
              type="button"
              onClick={() => void copy(command)}
              aria-label={`Copy: ${title}`}
              className="focusable rounded-sm text-cipher-muted underline underline-offset-4 hover:text-cipher-ink"
            >
              Copy
            </button>
          </div>
          <pre className="mt-2 overflow-x-auto rounded border border-cipher-line bg-cipher-raised p-4 font-mono text-sm leading-relaxed">{command}</pre>
        </div>
      ))}
    </section>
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
