import { api } from "../../api";
import { Seal } from "../../components/seal/Seal";
import { Button, useToast } from "../../components/ui";
import { formatDateTime, formatFromNow } from "../../lib/format";
import { useLoad } from "../../lib/useLoad";
import { ListSection } from "./ListSection";

export function SharesTab() {
  const { push } = useToast();
  const { data, error, reload } = useLoad(api.listShares);

  const revoke = async (id: string) => {
    const res = await api.revokeShare(id);
    push(res.ok ? { kind: "ok", text: "Link revoked." } : { kind: "error", text: res.error.message });
    await reload();
  };

  return (
    <ListSection
      look="mustard"
      title="Shared links"
      description="Anyone with one of these links can download the file until it expires."
      items={data}
      error={error}
      empty="No active links. Share a file from its details panel."
    >
      {(shares) => (
        <ul className="divide-y divide-line border-y border-line">
          {shares.map((share) => (
            <li key={share.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 py-5">
              <Seal tag={share.seal} className="w-20 shrink-0" />
              <div className="min-w-0 flex-1 basis-48">
                <h3 className="truncate text-lg font-semibold">{share.originalFilename}</h3>
                <p className="mt-0.5 text-[15px] text-ink-muted">
                  {share.downloadCount}{share.maxDownloads !== null && ` of ${share.maxDownloads}`} downloads
                  {share.hasPassword && ", password protected"}
                </p>
                <p className="text-sm text-ink-faint" title={formatDateTime(share.expiresAt)}>Expires {formatFromNow(share.expiresAt)}</p>
              </div>
              <Button variant="subtle" onClick={() => revoke(share.id)}>Revoke</Button>
            </li>
          ))}
        </ul>
      )}
    </ListSection>
  );
}
