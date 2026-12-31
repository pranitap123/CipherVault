import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api";
import type { Folder, VaultFile } from "../types";
import { formatBytes, formatDate, fileKind } from "../lib/format";
import { saveBlob } from "../lib/saveBlob";
import { FolderBar } from "../features/files/FolderBar";
import { ShareDialog } from "../features/files/ShareDialog";
import { UploadZone } from "../features/upload/UploadZone";
import { Button, EmptyState, Select, Spinner, useToast } from "../components/ui";
import { Tilt } from "../components/ui/Tilt";

type View = "grid" | "list";
type Section = "files" | "favorites" | "trash";

export function FilesPage() {
  const { push } = useToast();
  const [files, setFiles] = useState<VaultFile[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [section, setSection] = useState<Section>("files");
  const [folderId, setFolderId] = useState<string | null>(null);
  const [view, setView] = useState<View>("grid");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [sharing, setSharing] = useState<VaultFile | null>(null);

  const trashed = section === "trash";

  const load = useCallback(async () => {
    const [filesRes, foldersRes] = await Promise.all([api.listFiles({ trashed }), api.listFolders()]);
    if (filesRes.ok) setFiles(filesRes.data);
    else push({ kind: "error", text: filesRes.error.message });
    if (foldersRes.ok) setFolders(foldersRes.data);
    setLoading(false);
  }, [trashed, push]);

  useEffect(() => { void load(); }, [load]);

  const searching = search.trim() !== "";
  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return files.filter((f) => {
      if (section === "favorites" && !f.favorite) return false;
      if (query) return f.originalFilename.toLowerCase().includes(query);
      // Searching, favorites and the trash all look across every folder.
      return section !== "files" || f.folderId === folderId;
    });
  }, [files, search, section, folderId]);

  const active = files.find((f) => f.id === activeId) ?? null;

  const show = (next: Section) => {
    if ((next === "trash") !== trashed) {
      setLoading(true);
      setFiles([]);
    }
    setSection(next);
    setSelected(new Set());
    setActiveId(null);
  };

  const toggleSelect = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  /** Runs an action on each file, keeping whatever succeeded if one fails. */
  const forEachFile = async (
    ids: string[],
    action: (id: string) => ReturnType<typeof api.deleteFile>,
    done: (count: number) => string
  ) => {
    const succeeded = new Set<string>();
    for (const id of ids) {
      const res = await action(id);
      if (!res.ok) {
        push({ kind: "error", text: res.error.message });
        break;
      }
      succeeded.add(id);
    }
    if (succeeded.size === 0) return;
    setFiles((prev) => prev.filter((f) => !succeeded.has(f.id)));
    setSelected((prev) => new Set([...prev].filter((id) => !succeeded.has(id))));
    push({ kind: "ok", text: done(succeeded.size) });
  };

  const plural = (count: number) => `${count} file${count > 1 ? "s" : ""}`;
  const remove = (ids: string[]) => {
    if (trashed && !window.confirm(`Permanently delete ${plural(ids.length)}? This can't be undone.`)) return;
    void forEachFile(ids, api.deleteFile, (n) => (trashed ? `Permanently deleted ${plural(n)}.` : `Moved ${plural(n)} to trash.`));
  };
  const restore = (ids: string[]) => void forEachFile(ids, api.restoreFile, (n) => `Restored ${plural(n)}.`);

  const emptyTrash = async () => {
    if (!window.confirm("Permanently delete everything in the trash? This can't be undone.")) return;
    const res = await api.emptyTrash();
    if (res.ok) {
      setFiles([]);
      setSelected(new Set());
      push({ kind: "ok", text: "Trash emptied." });
    } else push({ kind: "error", text: res.error.message });
  };

  const update = async (id: string, patch: Parameters<typeof api.updateFile>[1]) => {
    const res = await api.updateFile(id, patch);
    if (res.ok) setFiles((prev) => prev.map((f) => (f.id === id ? res.data : f)));
    else push({ kind: "error", text: res.error.message });
  };
  const toggleFavorite = (file: VaultFile) => void update(file.id, { favorite: !file.favorite });

  const download = async (file: VaultFile) => {
    const res = await api.downloadFile(file.id);
    if (res.ok) saveBlob(res.data, file.originalFilename);
    else push({ kind: "error", text: res.error.message });
  };

  const emptyMessage = searching
    ? { title: "No matching files", body: "Try a different search." }
    : {
        files: folderId
          ? { title: "This folder is empty", body: "Drop a file above to add it here." }
          : { title: "Nothing here yet", body: "Drop a file above to store it encrypted." },
        favorites: { title: "No favorites", body: "Star a file to find it here." },
        trash: { title: "The trash is empty", body: "Deleted files stay here for 30 days." },
      }[section];

  return (
    <div className="flex gap-6">
      <div className="min-w-0 flex-1">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Files</h1>
          <div className="flex gap-1" role="group" aria-label="Section">
            {(["files", "favorites", "trash"] as const).map((s) => (
              <button
                key={s}
                aria-pressed={section === s}
                onClick={() => show(s)}
                className={`focusable rounded-lg px-3 py-1.5 text-sm capitalize ${
                  section === s ? "bg-accent-soft text-accent" : "text-ink-muted hover:bg-base-800"
                }`}
              >
                {s === "files" ? "All files" : s}
              </button>
            ))}
          </div>
        </div>

        {section === "files" && (
          <>
            <UploadZone folderId={folderId} onUploaded={(f) => setFiles((prev) => [f, ...prev])} />
            <FolderBar
              folders={folders}
              current={folderId}
              onOpen={(id) => { setFolderId(id); setSelected(new Set()); setActiveId(null); }}
              onChanged={load}
            />
          </>
        )}

        {/* Toolbar */}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <SearchIcon />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search files"
              aria-label="Search files"
              className="focusable w-full rounded-lg border border-line bg-base-850 py-2 pl-9 pr-3 text-sm placeholder:text-ink-faint"
            />
          </div>
          {trashed && files.length > 0 && <Button variant="danger" onClick={emptyTrash}>Empty trash</Button>}
          <div className="flex overflow-hidden rounded-lg border border-line">
            <button
              className={`focusable px-3 py-2 ${view === "grid" ? "bg-base-700 text-ink" : "text-ink-muted hover:bg-base-800"}`}
              onClick={() => setView("grid")}
              aria-label="Grid view"
              aria-pressed={view === "grid"}
            ><GridIcon /></button>
            <button
              className={`focusable px-3 py-2 ${view === "list" ? "bg-base-700 text-ink" : "text-ink-muted hover:bg-base-800"}`}
              onClick={() => setView("list")}
              aria-label="List view"
              aria-pressed={view === "list"}
            ><ListIcon /></button>
          </div>
        </div>

        {/* Selection bar */}
        {selected.size > 0 && (
          <div className="mt-4 flex items-center justify-between rounded-lg border border-accent/40 bg-accent-soft/40 px-4 py-2 text-sm">
            <span>{selected.size} selected</span>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
              {trashed && <Button variant="subtle" onClick={() => restore([...selected])}>Restore</Button>}
              <Button variant="danger" onClick={() => remove([...selected])}>Delete</Button>
            </div>
          </div>
        )}

        {/* Content */}
        <div className="mt-4">
          {loading ? (
            <div className="flex justify-center py-16 text-ink-muted"><Spinner /></div>
          ) : visible.length === 0 ? (
            <EmptyState {...emptyMessage} />
          ) : view === "grid" ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {visible.map((f) => (
                <Tilt key={f.id} strength={5}>
                  <FileCard
                    file={f}
                    selected={selected.has(f.id)}
                    onSelect={() => toggleSelect(f.id)}
                    onOpen={() => setActiveId(f.id)}
                    onFavorite={trashed ? undefined : () => toggleFavorite(f)}
                  />
                </Tilt>
              ))}
            </div>
          ) : (
            <FileTable
              files={visible}
              selected={selected}
              onToggle={toggleSelect}
              onOpen={(f) => setActiveId(f.id)}
              onFavorite={trashed ? undefined : toggleFavorite}
            />
          )}
        </div>
      </div>

      {active && (
        <DetailsPanel
          file={active}
          folders={folders}
          onClose={() => setActiveId(null)}
          onFavorite={() => toggleFavorite(active)}
          onDownload={() => download(active)}
          onShare={() => setSharing(active)}
          onRename={() => {
            const name = window.prompt("New name", active.originalFilename)?.trim();
            if (name && name !== active.originalFilename) void update(active.id, { originalFilename: name });
          }}
          onMove={(id) => void update(active.id, { folderId: id })}
          onRestore={() => restore([active.id])}
          onDelete={() => remove([active.id])}
        />
      )}
      {sharing && <ShareDialog file={sharing} onClose={() => setSharing(null)} />}
    </div>
  );
}

function FileCard({ file, selected, onSelect, onOpen, onFavorite }: {
  file: VaultFile; selected: boolean; onSelect: () => void; onOpen: () => void; onFavorite?: () => void;
}) {
  const displayName = file.originalFilename;
  return (
    <div className={`card group relative p-4 transition-colors hover:border-base-600 ${selected ? "ring-2 ring-accent" : ""}`}>
      <input
        type="checkbox"
        checked={selected}
        onChange={onSelect}
        className="absolute left-3 top-3 h-4 w-4 accent-accent opacity-0 transition-opacity group-hover:opacity-100 checked:opacity-100 focus-visible:opacity-100"
        aria-label={`Select ${displayName}`}
      />
      {onFavorite && (
        <button onClick={onFavorite} className="focusable absolute right-3 top-3 text-ink-faint hover:text-warn" aria-label={`Favorite ${displayName}`} aria-pressed={file.favorite}>
          <StarIcon filled={file.favorite} />
        </button>
      )}
      <button onClick={onOpen} className="focusable mt-3 flex w-full flex-col items-center gap-3 text-center">
        <FileGlyph mime={file.mimeType} />
        <span className="line-clamp-2 break-all text-sm text-ink">{displayName}</span>
      </button>
      <div className="mt-3 flex items-center justify-between text-xs text-ink-faint">
        <span>{formatBytes(file.sizeBytes)}</span>
        <LockBadge />
      </div>
    </div>
  );
}

function FileTable({ files, selected, onToggle, onOpen, onFavorite }: {
  files: VaultFile[]; selected: Set<string>; onToggle: (id: string) => void; onOpen: (f: VaultFile) => void; onFavorite?: (f: VaultFile) => void;
}) {
  return (
    <div className="card overflow-hidden">
      <table className="w-full text-sm">
        <thead className="border-b border-line text-left text-xs text-ink-faint">
          <tr>
            <th className="w-10 px-4 py-3"></th>
            <th className="px-4 py-3 font-medium">Name</th>
            <th className="hidden px-4 py-3 font-medium sm:table-cell">Type</th>
            <th className="hidden px-4 py-3 font-medium md:table-cell">Size</th>
            <th className="hidden px-4 py-3 font-medium lg:table-cell">Modified</th>
            <th className="w-10 px-4 py-3"></th>
          </tr>
        </thead>
        <tbody>
          {files.map((f) => {
            const displayName = f.originalFilename;
            return (
              <tr key={f.id} className="border-b border-line/60 last:border-0 hover:bg-base-850/60">
                <td className="px-4 py-3">
                  <input type="checkbox" checked={selected.has(f.id)} onChange={() => onToggle(f.id)} className="h-4 w-4 accent-accent" aria-label={`Select ${displayName}`} />
                </td>
                <td className="px-4 py-3">
                  <button onClick={() => onOpen(f)} className="focusable flex items-center gap-2 text-left text-ink hover:text-accent">
                    <FileGlyph mime={f.mimeType} small />
                    <span className="truncate">{displayName}</span>
                  </button>
                </td>
                <td className="hidden px-4 py-3 text-ink-muted sm:table-cell">{fileKind(f.mimeType)}</td>
                <td className="hidden px-4 py-3 text-ink-muted md:table-cell">{formatBytes(f.sizeBytes)}</td>
                <td className="hidden px-4 py-3 text-ink-muted lg:table-cell">{formatDate(f.updatedAt)}</td>
                <td className="px-4 py-3">
                  {onFavorite && (
                    <button onClick={() => onFavorite(f)} className="focusable text-ink-faint hover:text-warn" aria-label={`Favorite ${displayName}`} aria-pressed={f.favorite}>
                      <StarIcon filled={f.favorite} />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function DetailsPanel({ file, folders, onClose, onFavorite, onDownload, onShare, onRename, onMove, onRestore, onDelete }: {
  file: VaultFile;
  folders: Folder[];
  onClose: () => void;
  onFavorite: () => void;
  onDownload: () => void;
  onShare: () => void;
  onRename: () => void;
  onMove: (folderId: string | null) => void;
  onRestore: () => void;
  onDelete: () => void;
}) {
  return (
    // A bottom sheet on small screens, a side column on wide ones.
    <aside className="fixed inset-x-0 bottom-0 z-30 max-h-[80vh] overflow-y-auto xl:static xl:max-h-none xl:w-72 xl:shrink-0 xl:overflow-visible">
      <div className="card p-5 xl:sticky xl:top-24">
        <div className="mb-4 flex items-start justify-between">
          <h2 className="text-sm font-semibold text-ink">Details</h2>
          <button onClick={onClose} className="focusable text-ink-faint hover:text-ink" aria-label="Close details">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M18 6 6 18"/></svg>
          </button>
        </div>
        <div className="mb-4 hidden place-items-center rounded-lg bg-base-850 py-8 xl:grid">
          <FileGlyph mime={file.mimeType} />
        </div>
        <p className="break-all text-sm font-medium text-ink">{file.originalFilename}</p>
        <dl className="mt-4 space-y-2 text-xs">
          <Row k="Type" v={fileKind(file.mimeType)} />
          <Row k="Size" v={formatBytes(file.sizeBytes)} />
          <Row k="Encrypted" v="AES-256 at rest" />
          <Row k="Added" v={formatDate(file.createdAt)} />
          {file.deletedAt && <Row k="Deleted" v={formatDate(file.deletedAt)} />}
        </dl>
        {file.deletedAt ? (
          <div className="mt-5 flex flex-col gap-2">
            <Button onClick={onRestore}>Restore</Button>
            <Button variant="danger" onClick={onDelete}>Delete permanently</Button>
          </div>
        ) : (
          <div className="mt-5 flex flex-col gap-2">
            <Select label="Folder" value={file.folderId ?? ""} onChange={(e) => onMove(e.target.value || null)}>
              <option value="">No folder</option>
              {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </Select>
            <Button onClick={onDownload}>Download</Button>
            <Button variant="subtle" onClick={onShare}>Share…</Button>
            <Button variant="subtle" onClick={onRename}>Rename…</Button>
            <Button variant="subtle" onClick={onFavorite}>
              {file.favorite ? "Remove favorite" : "Add to favorites"}
            </Button>
            <Button variant="ghost" onClick={onDelete}>Move to trash</Button>
          </div>
        )}
      </div>
    </aside>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-ink-faint">{k}</dt>
      <dd className="text-right text-ink-muted">{v}</dd>
    </div>
  );
}

// --- glyphs ---
function FileGlyph({ mime, small }: { mime: string; small?: boolean }) {
  const size = small ? 18 : 30;
  const color = mime.startsWith("image/") ? "text-accent"
    : mime === "application/pdf" ? "text-danger"
    : mime.startsWith("text/") || mime.includes("markdown") ? "text-ok"
    : "text-ink-muted";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={color}>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Z" />
      <path d="M14 2v6h6" />
    </svg>
  );
}
function LockBadge() {
  return (
    <span className="inline-flex items-center gap-1 text-ok" title="Encrypted at rest">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
    </span>
  );
}
function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" className={filled ? "text-warn" : ""}>
      <path d="m12 2 3 6.5 7 .6-5.2 4.6 1.5 7L12 17l-6.3 3.7 1.5-7L2 9.1l7-.6L12 2Z" />
    </svg>
  );
}
function SearchIcon() {
  return <svg className="pointer-events-none absolute left-3 top-2.5 text-ink-faint" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>;
}
function GridIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>;
}
function ListIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>;
}
