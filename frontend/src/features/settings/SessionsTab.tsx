import { api } from "../../api";
import type { ApiResult } from "../../types";
import { Button, useToast } from "../../components/ui";
import { describeDevice, formatDate, formatDateTime } from "../../lib/format";
import { useLoad } from "../../lib/useLoad";
import { DeviceArt } from "./DeviceArt";
import { ListSection, ON_BAND } from "./ListSection";

export function SessionsTab() {
  const { push } = useToast();
  const { data, error, reload } = useLoad(api.listSessions);

  const signOut = async (request: Promise<ApiResult<null>>, text: string) => {
    const res = await request;
    push(res.ok ? { kind: "ok", text } : { kind: "error", text: res.error.message });
    await reload();
  };

  return (
    <ListSection
      look="blue"
      title="Devices"
      description="Where you're signed in. Signing a device out takes effect immediately."
      items={data}
      error={error}
      empty="No active sessions."
      action={
        data && data.length > 1 && (
          <Button className={ON_BAND} onClick={() => signOut(api.revokeOtherSessions(), "Signed out of other devices.")}>
            Sign out others
          </Button>
        )
      }
    >
      {(sessions) => (
        <ul className="grid gap-5 sm:grid-cols-2">
          {sessions.toSorted((a, b) => Number(b.current) - Number(a.current)).map((session) => (
            <li key={session.id} className="card flex flex-col overflow-hidden">
              <DeviceArt userAgent={session.userAgent} className={`w-full py-5 ${session.current ? "bg-block-mint" : "bg-block-pink"}`} />
              <div className="flex flex-1 items-end justify-between gap-3 p-5">
                <div className="min-w-0">
                  <h3 className="break-words text-lg font-semibold">{describeDevice(session.userAgent)}</h3>
                  <p className="mt-1 text-[15px] text-ink-muted">
                    {session.current ? "This device" : `Last active ${formatDateTime(session.lastUsedAt)}`}
                  </p>
                  <p className="text-sm text-ink-faint">
                    {session.ip && `${session.ip}, `}signed in {formatDate(session.createdAt)}
                  </p>
                </div>
                {!session.current && (
                  <Button variant="subtle" className="shrink-0" onClick={() => signOut(api.revokeSession(session.id), "Device signed out.")}>
                    Sign out
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </ListSection>
  );
}
