import { useState } from "react";
import { api } from "../../api";
import type { VaultFile } from "../../types";
import { Button, CopyField, Dialog, Field, Select } from "../../components/ui";

export function ShareDialog({ file, onClose }: { file: VaultFile; onClose: () => void }) {
  const [hours, setHours] = useState("24");
  const [password, setPassword] = useState("");
  const [limit, setLimit] = useState("");
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const create = async () => {
    setError(null);
    setLoading(true);
    const res = await api.createShare(file.id, {
      expiresInHours: Number(hours),
      password: password || undefined,
      maxDownloads: limit ? Number(limit) : undefined,
    });
    setLoading(false);
    if (res.ok) setUrl(res.data);
    else setError(res.error.message);
  };

  return (
    <Dialog title={`Share ${file.originalFilename}`} onClose={onClose}>
      {url ? (
        <div className="flex flex-col gap-4">
          <CopyField label="Link" value={url} />
          <p className="text-sm text-ink-muted">
            Copy it now; it can't be shown again. You can revoke it under Settings → Shared links.
          </p>
          <Button onClick={onClose}>Done</Button>
        </div>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void create(); }}>
          <Select label="Expires after" value={hours} onChange={(e) => setHours(e.target.value)}>
            <option value="1">1 hour</option>
            <option value="24">1 day</option>
            <option value="168">7 days</option>
            <option value="720">30 days</option>
          </Select>
          <Field
            label="Password (optional)"
            type="password"
            minLength={4}
            maxLength={72}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Field
            label="Download limit (optional)"
            type="number"
            min={1}
            max={1000}
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            error={error ?? undefined}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={loading}>Create link</Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
