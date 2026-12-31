import { useState } from "react";
import { api } from "../../api";
import type { ApiResult, Folder } from "../../types";
import { Button, NameDialog, useToast } from "../../components/ui";

/** Breadcrumbs for the open folder, its subfolders, and folder actions. */
export function FolderBar({ folders, current, onOpen, onChanged }: {
  folders: Folder[];
  current: string | null;
  onOpen: (id: string | null) => void;
  onChanged: () => Promise<void>;
}) {
  const { push } = useToast();
  const [naming, setNaming] = useState<"new" | "rename" | null>(null);
  const byId = new Map(folders.map((f) => [f.id, f]));
  const trail: Folder[] = [];
  for (let folder = current ? byId.get(current) : undefined; folder; folder = byId.get(folder.parentId ?? "")) {
    trail.unshift(folder);
  }
  const open = trail.at(-1);

  const apply = async (request: Promise<ApiResult<unknown>>) => {
    const res = await request;
    if (res.ok) await onChanged();
    else push({ kind: "error", text: res.error.message });
    return res.ok;
  };
  const remove = async (folder: Folder) => {
    if (await apply(api.deleteFolder(folder.id))) onOpen(folder.parentId);
  };

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Folders" className="flex flex-wrap items-center gap-1 text-sm">
          <button className="focusable rounded px-1 text-ink-muted hover:text-accent" onClick={() => onOpen(null)}>
            My vault
          </button>
          {trail.map((folder) => (
            <span key={folder.id} className="flex items-center gap-1">
              <span className="text-ink-faint" aria-hidden>/</span>
              <button
                className={`focusable rounded px-1 hover:text-accent ${folder === open ? "text-ink" : "text-ink-muted"}`}
                onClick={() => onOpen(folder.id)}
                aria-current={folder === open ? "page" : undefined}
              >
                {folder.name}
              </button>
            </span>
          ))}
        </nav>
        <div className="flex gap-1">
          {open && <Button variant="ghost" onClick={() => setNaming("rename")}>Rename</Button>}
          {open && <Button variant="ghost" onClick={() => remove(open)}>Delete folder</Button>}
          <Button variant="subtle" onClick={() => setNaming("new")}>New folder</Button>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {folders.filter((f) => f.parentId === current).map((folder) => (
          <button
            key={folder.id}
            onClick={() => onOpen(folder.id)}
            className="focusable flex items-center gap-2 rounded border border-line bg-surface px-3 py-2 text-sm hover:border-line-strong"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-accent" aria-hidden>
              <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
            </svg>
            {folder.name}
          </button>
        ))}
      </div>
      {naming === "new" && (
        <NameDialog
          title="New folder"
          submit="Create folder"
          onSubmit={(name) => void apply(api.createFolder(name, current))}
          onClose={() => setNaming(null)}
        />
      )}
      {naming === "rename" && open && (
        <NameDialog
          title="Rename folder"
          initial={open.name}
          submit="Rename"
          onSubmit={(name) => void apply(api.renameFolder(open.id, name))}
          onClose={() => setNaming(null)}
        />
      )}
    </div>
  );
}
