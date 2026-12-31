import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import { ConfirmDialog, Spinner, useToast } from "../components/ui";
import { UsersPanel } from "../features/admin/UsersPanel";
import { FilesPanel } from "../features/admin/FilesPanel";
import { AuditPanel } from "../features/audit/AuditPanel";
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
      <h1 className="text-3xl font-semibold tracking-tight">Admin</h1>
      {user?.isDemo && (
        <p className="mt-2 text-ink-muted">You're using the demo admin, so this shows demo accounts and their files only.</p>
      )}

      <div className="mt-8 grid gap-x-12 gap-y-10 lg:grid-cols-2">
        <section>
          <h2 className="mb-3 text-xl font-semibold">Members</h2>
          <UsersPanel users={users} currentUserId={user?.id ?? ""} onRoleChange={handleRoleChange} />
        </section>
        <section>
          <h2 className="mb-3 text-xl font-semibold">Everyone's files</h2>
          <FilesPanel files={files} users={users} onDelete={setDeleting} />
        </section>
      </div>

      <section className="mt-14">
        <h2 className="mb-4 text-xl font-semibold">Audit log</h2>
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
