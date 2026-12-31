import type { AdminFile, AdminUser } from "../../types";
import { Button } from "../../components/ui";
import { Seal } from "../../components/seal/Seal";
import { formatBytes } from "../../lib/format";

export function FilesPanel({ files, users, onDelete }: {
  files: AdminFile[];
  users: AdminUser[];
  onDelete: (file: AdminFile) => void;
}) {
  if (files.length === 0) return <p className="text-ink-muted">Nobody has uploaded anything yet.</p>;
  const emails = new Map(users.map((user) => [user.id, user.email]));
  return (
    <ul className="max-h-[26rem] divide-y divide-line overflow-y-auto border-y border-line">
      {files.map((file) => (
        <li key={file.id} className="flex items-center justify-between gap-4 py-3">
          <Seal tag={file.seal} className="w-11 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate">{file.originalFilename}</p>
            <p className="truncate text-sm text-ink-faint">
              {emails.get(file.ownerId) ?? "Deleted user"}, {formatBytes(file.sizeBytes)}
            </p>
          </div>
          <Button variant="ghost" onClick={() => onDelete(file)} aria-label={`Delete ${file.originalFilename}`}>Delete</Button>
        </li>
      ))}
    </ul>
  );
}
