import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import { ConfirmDialog, Spinner, useToast } from "../components/ui";
import { UsersPanel } from "../features/admin/UsersPanel";
import { FilesPanel } from "../features/admin/FilesPanel";
import { AuditPanel } from "../features/audit/AuditPanel";
import { Band } from "../components/seal/Band";
import { formatBytes } from "../lib/format";
import type { AdminFile, AdminUser } from "../types";

export function AdminPage() {
  const { user } = useAuth();
  const { push } = useToast();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [files, setFiles] = useState<AdminFile[]>([]);
  const [deleting, setDeleting] = useState<AdminFile | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [usersRes, filesRes] = await Promise.all([
      api.listAllUsers(),
      api.listAllFiles(),
    ]);

    setLoading(false);

    if (usersRes.ok === false) {
      push({ kind: "error", text: usersRes.error.message });
      return;
    }
    if (filesRes.ok === false) {
      push({ kind: "error", text: filesRes.error.message });
      return;
    }

    setUsers(usersRes.data);
    setFiles(filesRes.data);
  }, [push]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRoleChange = async (userId: string, role: "USER" | "ADMIN") => {
    const previous = users;
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role } : u)));

    const res = await api.updateUserRole(userId, role);

    if (res.ok === false) {
      setUsers(previous); // revert the optimistic update
      push({ kind: "error", text: res.error.message });
      return;
    }

    push({ kind: "ok", text: `${res.data.email} is now ${role === "ADMIN" ? "an admin" : "a member"}.` });
  };

  const handleDeleteFile = async (fileId: string) => {
    const previous = files;
    setFiles((prev) => prev.filter((f) => f.id !== fileId));

    const res = await api.deleteAnyFile(fileId);

    if (res.ok === false) {
      setFiles(previous);
      push({ kind: "error", text: res.error.message });
      return;
    }

    push({ kind: "ok", text: "File deleted." });
  };

  if (loading) {
    return (
      <div className="grid min-h-[50vh] place-items-center text-ink-muted">
        <Spinner />
      </div>
    );
  }

  return (
    <div>
      <Band look="blue">
        <h1 className="display text-4xl sm:text-6xl">Admin</h1>
        <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4">
          <Total label={users.length === 1 ? "member" : "members"} value={users.length} />
          <Total label={files.length === 1 ? "file" : "files"} value={files.length} />
          <Total label="stored" value={formatBytes(files.reduce((sum, file) => sum + file.sizeBytes, 0))} />
        </dl>
        {user?.isDemo && <p className="mt-6">This is the demo admin, so it only sees demo accounts and their files.</p>}
      </Band>

      <div className="mt-10 grid gap-x-12 gap-y-10 lg:grid-cols-2">
        <section className="min-w-0">
          <h2 className="display mb-3 text-2xl">Members</h2>
          <UsersPanel users={users} currentUserId={user?.id ?? ""} onRoleChange={handleRoleChange} />
        </section>
        <section className="min-w-0">
          <h2 className="display mb-3 text-2xl">Everyone's files</h2>
          <FilesPanel files={files} users={users} onDelete={setDeleting} />
        </section>
      </div>

      <section className="mt-14">
        <h2 className="display mb-4 text-2xl">Audit log</h2>
        <AuditPanel load={api.auditLogs} users={users} />
      </section>

      {deleting && (
        <ConfirmDialog
          title="Delete this file for good?"
          body={`"${deleting.originalFilename}" skips its owner's trash and can't be recovered.`}
          confirm="Delete file"
          onConfirm={() => void handleDeleteFile(deleting.id)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

function Total({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt>{label}</dt>
      <dd className="font-display text-3xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}
