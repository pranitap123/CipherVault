import { api } from "../../api";
import type { ApiResult } from "../../types";
import { Button, useToast } from "../../components/ui";
import { describeDevice, formatDateTime } from "../../lib/format";
import { useLoad } from "../../lib/useLoad";
import { ListCard } from "./ListCard";

export function SessionsTab() {
  const { push } = useToast();
  const { data, error, reload } = useLoad(api.listSessions);

  const signOut = async (request: Promise<ApiResult<null>>, text: string) => {
    const res = await request;
    push(res.ok ? { kind: "ok", text } : { kind: "error", text: res.error.message });
    await reload();
  };

  return (
    <ListCard
      title="Devices"
      description="Where you're signed in. Signing a device out takes effect immediately."
      items={data}
      error={error}
      empty="No active sessions."
      action={
        data && data.length > 1 && (
          <Button variant="subtle" onClick={() => signOut(api.revokeOtherSessions(), "Signed out of other devices.")}>
            Sign out others
          </Button>
        )
      }
    >
      {(session) => (
        <>
          <div>
            <p>{describeDevice(session.userAgent)}{session.current && <span className="ml-2 text-xs text-ok">This device</span>}</p>
            <p className="text-xs text-ink-faint">
              {session.ip && `${session.ip} · `}Last active {formatDateTime(session.lastUsedAt)}
            </p>
          </div>
          {!session.current && (
            <Button variant="ghost" onClick={() => signOut(api.revokeSession(session.id), "Device signed out.")}>Sign out</Button>
          )}
        </>
      )}
    </ListCard>
  );
}
