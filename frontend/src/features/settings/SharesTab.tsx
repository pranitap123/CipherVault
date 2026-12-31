import { api } from "../../api";
import { Button, useToast } from "../../components/ui";
import { formatDateTime } from "../../lib/format";
import { useLoad } from "../../lib/useLoad";
import { ListCard } from "./ListCard";

export function SharesTab() {
  const { push } = useToast();
  const { data, error, reload } = useLoad(api.listShares);

  const revoke = async (id: string) => {
    const res = await api.revokeShare(id);
    push(res.ok ? { kind: "ok", text: "Link revoked." } : { kind: "error", text: res.error.message });
    await reload();
  };

  return (
    <ListCard
      title="Shared links"
      description="Anyone with one of these links can download the file."
      items={data}
      error={error}
      empty="No active links. Share a file from its details panel."
    >
      {(share) => (
        <>
          <div className="min-w-0">
            <p className="truncate">{share.originalFilename}</p>
            <p className="text-xs text-ink-faint">
              {share.downloadCount}{share.maxDownloads !== null && ` of ${share.maxDownloads}`} downloads
              {share.hasPassword && " · password"} · expires {formatDateTime(share.expiresAt)}
            </p>
          </div>
          <Button variant="ghost" onClick={() => revoke(share.id)}>Revoke</Button>
        </>
      )}
    </ListCard>
  );
}
