import type { ReactNode } from "react";
import { Spinner } from "../../components/ui";

/** A titled list with loading, error and empty states. */
export function ListCard<T extends { id: string }>({ title, description, items, error, empty, action, children }: {
  title: string;
  description: string;
  items: T[] | null;
  error: string | null;
  empty: string;
  action?: ReactNode;
  children: (item: T) => ReactNode;
}) {
  return (
    <div className="card max-w-2xl p-6">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          <p className="mt-1 text-sm text-ink-muted">{description}</p>
        </div>
        {action}
      </div>
      {error ? (
        <p className="text-sm text-danger" role="alert">{error}</p>
      ) : !items ? (
        <div className="py-4 text-ink-muted"><Spinner /></div>
      ) : items.length === 0 ? (
        <p className="py-4 text-sm text-ink-faint">{empty}</p>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-4 py-3 text-sm">{children(item)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
