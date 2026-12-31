import type { ComponentProps, ReactNode } from "react";
import { Band } from "../../components/seal/Band";
import { Spinner } from "../../components/ui";

/** A settings section that lists things, with loading, error and empty states. */
export function ListSection<T extends { id: string }>({ look, title, description, items, error, empty, action, children }: {
  look: ComponentProps<typeof Band>["look"];
  title: string;
  description: string;
  items: T[] | null;
  error: string | null;
  empty: string;
  action?: ReactNode;
  /** Draws the items when there are any. */
  children: (items: T[]) => ReactNode;
}) {
  return (
    <section>
      <Band look={look}>
        <h2 className="display text-3xl">{title}</h2>
        <p className="mt-2 max-w-md text-lg">{description}</p>
        {action && <div className="mt-5">{action}</div>}
      </Band>
      <div className="mt-6">
        {error ? (
          <p className="text-danger" role="alert">{error}</p>
        ) : !items ? (
          <div className="py-4 text-ink-muted"><Spinner /></div>
        ) : items.length === 0 ? (
          <p className="py-4 text-ink-muted">{empty}</p>
        ) : (
          children(items)
        )}
      </div>
    </section>
  );
}

/** For actions that sit on a coloured band. */
export const ON_BAND = "!bg-cipher !text-cipher-ink enabled:hover:!bg-cipher-raised";
