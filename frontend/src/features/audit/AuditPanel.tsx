import { useCallback, useEffect, useState } from "react";
import type { AdminUser, ApiResult, AuditFilter, AuditLog, AuditPage } from "../../types";
import { AUDIT_ACTIONS, formatAction, formatDay, formatTime } from "../../lib/format";
import { ActionTile } from "./ActionTile";
import { Button, Field, Select, Spinner } from "../../components/ui";

/** Date inputs give a local calendar day; the API takes instants. */
const dayStart = (day: string) => (day ? new Date(`${day}T00:00:00`).toISOString() : undefined);
const dayEnd = (day: string) => (day ? new Date(`${day}T23:59:59.999`).toISOString() : undefined);

/** The API returns the newest first, so each day's entries are already together. */
function byDay(logs: AuditLog[]) {
  const days = new Map<string, AuditLog[]>();
  for (const log of logs) {
    const day = formatDay(log.createdAt);
    days.set(day, [...(days.get(day) ?? []), log]);
  }
  return [...days];
}

export function AuditPanel({ load, users }: {
  /** Must be stable between renders. */
  load: (filter: AuditFilter) => Promise<ApiResult<AuditPage>>;
  /** Pass to allow filtering by user. */
  users?: AdminUser[];
}) {
  const [action, setAction] = useState("");
  const [userId, setUserId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const query = useCallback(
    (after?: string) =>
      load({
        action: action || undefined,
        userId: userId || undefined,
        from: dayStart(from),
        to: dayEnd(to),
        cursor: after,
      }),
    [load, action, userId, from, to]
  );

  useEffect(() => {
    let current = true;
    void query().then((res) => {
      if (!current) return; // the filters changed while this was loading
      setLoading(false);
      setError(res.ok ? null : res.error.message);
      setLogs(res.ok ? res.data.logs : []);
      setCursor(res.ok ? res.data.nextCursor : null);
    });
    return () => { current = false; };
  }, [query]);

  const loadMore = async () => {
    if (!cursor) return;
    const res = await query(cursor);
    if (!res.ok) return setError(res.error.message);
    setLogs((prev) => [...prev, ...res.data.logs]);
    setCursor(res.data.nextCursor);
  };

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select label="Action" value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">All actions</option>
          {AUDIT_ACTIONS.filter((a) => users || !a.startsWith("ADMIN_")).map((a) => (
            <option key={a} value={a}>{formatAction(a)}</option>
          ))}
        </Select>
        {users && (
          <Select label="User" value={userId} onChange={(e) => setUserId(e.target.value)}>
            <option value="">All users</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.email}</option>)}
          </Select>
        )}
        <Field label="From" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        <Field label="To" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
      </div>

      {error && <p className="mt-4 text-sm text-danger" role="alert">{error}</p>}
      {loading ? (
        <div className="flex justify-center py-8 text-ink-muted"><Spinner /></div>
      ) : logs.length === 0 && !error ? (
        <p className="py-8 text-center text-sm text-ink-faint">No matching activity.</p>
      ) : (
        byDay(logs).map(([day, entries]) => (
          <section key={day} className="mt-8">
            <h3 className="font-display text-lg font-bold">{day}</h3>
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {entries.map((log) => (
                <li key={log.id} className="flex items-center gap-4 py-3">
                  <ActionTile action={log.action} />
                  <div className="min-w-0 flex-1">
                    <p className="break-words">
                      <span className="font-medium">{formatAction(log.action)}</span>
                      {log.resource && <span className="text-ink-muted"> {log.resource}</span>}
                    </p>
                    <p className="truncate text-sm text-ink-faint">
                      {[users && (log.userEmail ?? "Deleted user"), log.ip].filter(Boolean).join(", ")}
                    </p>
                  </div>
                  <time dateTime={log.createdAt} className="shrink-0 text-sm tabular-nums text-ink-muted">{formatTime(log.createdAt)}</time>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {cursor && <Button variant="subtle" className="mt-6" onClick={loadMore}>Load more</Button>}
    </div>
  );
}
