import { lazy, Suspense, useEffect, useState } from "react";
import { api } from "../../api";
import type { VaultFile } from "../../types";
import { Dialog, Spinner } from "../../components/ui";

const PdfPages = lazy(() => import("./PdfPages"));

export function PreviewDialog({ file, onClose }: { file: VaultFile; onClose: () => void }) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    void api.downloadFile(file.id).then((res) => {
      if (!current) return;
      if (res.ok) setBlob(res.data);
      else setError(res.error.message);
    });
    return () => { current = false; };
  }, [file.id]);

  const loading = <div className="grid h-40 place-items-center text-ink-muted"><Spinner /></div>;
  return (
    <Dialog title={file.originalFilename} onClose={onClose} wide>
      {error ? (
        <p className="text-danger" role="alert">{error}</p>
      ) : !blob ? (
        loading
      ) : file.mimeType === "application/pdf" ? (
        <Suspense fallback={loading}><PdfPages blob={blob} name={file.originalFilename} /></Suspense>
      ) : (
        <ImagePreview blob={blob} name={file.originalFilename} />
      )}
    </Dialog>
  );
}

function ImagePreview({ blob, name }: { blob: Blob; name: string }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url && <img src={url} alt={name} className="mx-auto max-h-[70vh]" />;
}
