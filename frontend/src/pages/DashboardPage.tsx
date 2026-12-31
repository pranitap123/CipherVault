import { useCallback } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import type { StorageStats, User, VaultFile } from "../types";
import { Spinner } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { TileField } from "../components/seal/TileField";
import { PALETTES } from "../components/seal/tiles";
import { FileCover } from "../features/files/FileCover";
import { UploadZone } from "../features/upload/UploadZone";
import { formatAction, formatBytes, formatDateTime } from "../lib/format";
import { useLoad } from "../lib/useLoad";

const noFilter = () => api.myActivity({});

export function DashboardPage() {
  const { user } = useAuth();
  const files = useLoad(api.listFiles);
  const stats = useLoad(api.storageStats);
  const activity = useLoad(noFilter);

  const reloadFiles = files.reload, reloadStats = stats.reload, reloadActivity = activity.reload;
  const refresh = useCallback(() => {
    void reloadFiles();
    void reloadStats();
    void reloadActivity();
  }, [reloadFiles, reloadStats, reloadActivity]);

  const firstName = user?.name.split(" ")[0];

  return (
    <div>
      <div className="grid overflow-hidden rounded-md bg-block-mustard text-cipher md:grid-cols-[1.25fr_1fr]">
        <div className="p-6 sm:p-10">
          <h1 className="display text-4xl sm:text-6xl">{firstName ? `Hello, ${firstName}` : "Your vault"}</h1>
          <p className="mt-4 min-h-7 text-lg">
            {stats.data && (stats.data.fileCount
              ? `${stats.data.fileCount} file${stats.data.fileCount === 1 ? "" : "s"}, each sealed with its own key.`
              : "Upload your first file and watch it get its seal.")}
          </p>
        </div>
        <TileField columns={8} rows={4} palette={PALETTES[4]} className="h-24 w-full md:h-full" />
      </div>
      <div className="mt-5">
        <UploadZone folderId={null} onUploaded={refresh} />
      </div>

      <div className="mt-10 grid gap-x-12 gap-y-10 lg:grid-cols-[1fr_16rem]">
        <section>
          <div className="flex items-baseline justify-between">
            <h2 className="display text-2xl">Recent files</h2>
            <Link to="/app/files" className="link">All files</Link>
          </div>
          <RecentFiles files={files.data} error={files.error} />
        </section>

        <div className="space-y-10">
          {stats.data && <Storage stats={stats.data} />}
          {user && !user.isDemo && <Protection user={user} />}
          <section>
            <h2 className="font-semibold">Latest activity</h2>
            {activity.error && <p className="mt-2 text-danger">{activity.error}</p>}
            <ul className="mt-3 space-y-3 text-[15px]">
              {activity.data?.logs.slice(0, 5).map((log) => (
                <li key={log.id}>
                  <p className="break-words">
                    {formatAction(log.action)} <span className="text-ink-muted">{log.resource}</span>
                  </p>
                  <p className="text-sm text-ink-faint">{formatDateTime(log.createdAt)}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

function RecentFiles({ files, error }: { files: VaultFile[] | null; error: string | null }) {
  if (error) return <p className="mt-4 text-danger" role="alert">{error}</p>;
  if (!files) return <div className="py-10 text-ink-muted"><Spinner /></div>;
  if (files.length === 0) return <p className="mt-4 text-ink-muted">Nothing here yet. Your first upload will show up here.</p>;
  const recent = files.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);
  return (
    <ul className="mt-5 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 xl:grid-cols-4">
      {recent.map((file) => (
        <li key={file.id} className="min-w-0">
          <Link to="/app/files" state={{ fileId: file.id }} className="focusable group block rounded-md">
            <FileCover file={file} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Storage({ stats }: { stats: StorageStats }) {
  const fraction = Math.min(1, stats.usedBytes / stats.quotaBytes);
  return (
    <section>
      <h2 className="font-semibold">Storage</h2>
      <p className="mt-2 text-[15px]">
        {formatBytes(stats.usedBytes)} <span className="text-ink-muted">of {formatBytes(stats.quotaBytes)}</span>
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-subtle">
        <div className={`h-full ${fraction > 0.9 ? "bg-danger" : "bg-accent"}`} style={{ width: `${fraction * 100}%` }} />
      </div>
      {stats.trashedCount > 0 && (
        <p className="mt-2 text-sm text-ink-faint">
          Includes {stats.trashedCount} file{stats.trashedCount > 1 ? "s" : ""} in the trash.
        </p>
      )}
    </section>
  );
}

function Protection({ user }: { user: User }) {
  const { data: sessions } = useLoad(api.listSessions);
  return (
    <section>
      <h2 className="font-semibold">Account</h2>
      <dl className="mt-2 space-y-1.5 text-[15px]">
        <div className="flex justify-between gap-4">
          <dt className="text-ink-muted">Two-factor</dt>
          <dd>{user.mfaEnabled ? "On" : <Link to="/app/settings" state={{ tab: "security" }} className="link">Turn on</Link>}</dd>
        </div>
        {sessions && <div className="flex justify-between gap-4">
          <dt className="text-ink-muted">Signed in on</dt>
          <dd>
            <Link to="/app/settings" state={{ tab: "devices" }} className="link">
              {sessions.length} device{sessions.length === 1 ? "" : "s"}
            </Link>
          </dd>
        </div>}
      </dl>
    </section>
  );
}
