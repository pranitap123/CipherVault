import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../api";
import type { SharedFileInfo } from "../types";
import { formatBytes, formatDateTime } from "../lib/format";
import { saveBlob } from "../lib/saveBlob";
import { Button, Field, Spinner } from "../components/ui";

export function SharedFilePage() {
  const token = useLocation().hash.slice(1);
  const [info, setInfo] = useState<SharedFileInfo | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    void api.sharedFileInfo(token).then((res) => {
      if (res.ok) setInfo(res.data);
      else setError(token ? res.error.message : "This link is incomplete. Ask for it again.");
    });
  }, [token]);

  const download = async () => {
    setError(null);
    setDownloading(true);
    const res = await api.downloadSharedFile(token, password || undefined);
    setDownloading(false);
    if (res.ok) saveBlob(res.data.blob, res.data.filename);
    else setError(res.error.message);
  };

  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="card w-full max-w-sm p-6">
        <h1 className="text-lg font-semibold">Shared file</h1>
        {!info && !error && <div className="mt-4 text-ink-muted"><Spinner /></div>}
        {info && (
          <form className="mt-4 flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void download(); }}>
            {info.requiresPassword ? (
              <Field label="Password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            ) : (
              <p className="break-all text-sm">
                {info.originalFilename}{" "}
                <span className="text-ink-faint">({formatBytes(Number(info.sizeBytes))})</span>
              </p>
            )}
            <Button type="submit" loading={downloading}>Download</Button>
            <p className="text-xs text-ink-faint">Available until {formatDateTime(info.expiresAt)}</p>
          </form>
        )}
        {error && <p className="mt-4 text-sm text-danger" role="alert">{error}</p>}
        <Link to="/" className="mt-6 block text-xs text-accent hover:text-accent-hover">What is CipherVault?</Link>
      </div>
    </main>
  );
}
