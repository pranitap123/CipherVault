import type { AdminUser, Role } from "../../types";
import { PersonTile } from "../../components/seal/PersonTile";
import { formatDate } from "../../lib/format";

export function UsersPanel({ users, currentUserId, onRoleChange }: {
  users: AdminUser[];
  currentUserId: string;
  onRoleChange: (userId: string, role: Role) => Promise<void>;
}) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {users.map((user) => (
        <li key={user.id} className="flex items-center justify-between gap-4 py-3">
          <PersonTile id={user.id} className="w-11" />
          <div className="min-w-0 flex-1">
            <p className="truncate">{user.email}</p>
            <p className="text-sm text-ink-faint">Joined {formatDate(user.createdAt)}</p>
          </div>
          {user.id === currentUserId ? (
            <span className="shrink-0 text-[15px] text-ink-muted">Admin (you)</span>
          ) : (
            <select
              aria-label={`Role for ${user.email}`}
              value={user.role}
              onChange={(e) => void onRoleChange(user.id, e.target.value as Role)}
              className="focusable rounded border border-line-strong bg-surface px-2 py-1.5 text-[15px]"
            >
              <option value="USER">Member</option>
              <option value="ADMIN">Admin</option>
            </select>
          )}
        </li>
      ))}
    </ul>
  );
}
