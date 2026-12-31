import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { api } from "../api";
import type { SharedFileInfo } from "../types";
import { formatBytes, formatDateTime } from "../lib/format";
import { saveBlob } from "../lib/saveBlob";
import { SplitLayout } from "../components/layout/SplitLayout";
import { Seal } from "../components/seal/Seal";
import { PALETTES } from "../components/seal/tiles";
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

  const seal = info && !info.requiresPassword ? info.seal : null;
  return (
    <SplitLayout palette={PALETTES[3]} art={seal && <SharedSeal tag={seal} />} title="Shared file" subtitle="Someone sent you this file with CipherVault.">
        {!info && !error && <div className="mt-4 text-ink-muted"><Spinner /></div>}
        {info && (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void download(); }}>
            {info.requiresPassword ? (
              <Field label="Password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            ) : (
              <p className="break-words text-lg font-medium">
                {info.originalFilename}{" "}
                <span className="font-normal text-ink-faint">({formatBytes(Number(info.sizeBytes))})</span>
              </p>
            )}
            <Button type="submit" loading={downloading}>Download</Button>
            <p className="text-sm text-ink-faint">Available until {formatDateTime(info.expiresAt)}</p>
          </form>
        )}
        {error && <p className="mt-4 text-sm text-danger" role="alert">{error}</p>}
        <Link to="/" className="mt-6 block text-sm link w-fit">What is CipherVault?</Link>
    </SplitLayout>
  );
}

function SharedSeal({ tag }: { tag: string }) {
  return (
    <div className="grid h-full place-items-center bg-cipher p-5 lg:p-16">
      <figure className="flex h-full items-center gap-5 lg:block lg:h-auto lg:w-full lg:max-w-md">
        <Seal tag={tag} animate className="h-full lg:h-auto lg:w-full" />
        <figcaption className="text-cipher-muted lg:mt-5">This file's seal, drawn from its encryption tag.</figcaption>
      </figure>
    </div>
  );
}
