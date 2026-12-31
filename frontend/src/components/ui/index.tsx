import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";

import { SealProgress } from "../seal/Seal";

// --- Button ---
type Variant = "primary" | "ghost" | "danger" | "subtle";
export function Button({
  variant = "primary",
  loading,
  className = "",
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  loading?: boolean;
}) {
  const base =
    "focusable inline-flex items-center justify-center gap-2 rounded px-4 py-2 text-[15px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55";
  const styles: Record<Variant, string> = {
    primary: "bg-accent text-accent-on enabled:hover:bg-accent-hover",
    subtle: "border border-line-strong bg-surface text-ink enabled:hover:bg-hover",
    ghost: "text-ink-muted enabled:hover:bg-hover enabled:hover:text-ink",
    danger: "border border-danger/50 bg-surface text-danger enabled:hover:bg-danger/10",
  };
  return (
    <button
      className={`${base} ${styles[variant]} ${className}`}
      disabled={disabled || loading}
      {...rest}
    >
      {loading && <Spinner size={14} />}
      {children}
    </button>
  );
}

// --- Input ---
export function Field({
  label,
  error,
  hint,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input
        className={`focusable h-10 w-full rounded border bg-surface px-3 text-[15px] text-ink placeholder:text-ink-faint disabled:bg-hover disabled:text-ink-muted ${
          error ? "border-danger" : "border-line-strong"
        }`}
        {...rest}
      />
      {error ? (
        <span className="mt-1.5 block text-sm text-danger">{error}</span>
      ) : hint ? (
        <span className="mt-1.5 block text-sm text-ink-faint">{hint}</span>
      ) : null}
    </label>
  );
}

// --- Spinner ---
export function Spinner({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="animate-spin" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" fill="none" opacity="0.25" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}

// --- Toast system ---
type Toast = { id: string; kind: "ok" | "error"; text: string };
const ToastCtx = createContext<{ push: (t: Omit<Toast, "id">) => void } | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev, { ...t, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 4000);
  }, []);
  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`card px-4 py-3 text-[15px] shadow-md ${
              t.kind === "error" ? "border-danger/50 text-danger" : "border-ok/50 text-ok"
            }`}
            role="status"
          >
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}

// --- Empty state ---
export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-md border border-dashed border-line-strong px-6 py-14 text-center">
      <SealProgress fraction={0} className="mx-auto mb-5 w-16" />
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-1 text-ink-muted">{body}</p>
    </div>
  );
}

// --- Dialog ---
/** Native <dialog>, which handles focus trapping, Escape and the backdrop. */
export function Dialog({ title, onClose, wide, children }: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => e.target === ref.current && onClose()}
      className={`m-auto w-[calc(100%-2rem)] rounded-md border border-line bg-surface p-0 text-ink shadow-xl backdrop:bg-black/45 ${wide ? "max-w-4xl" : "max-w-md"}`}
    >
      <div className="p-6">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="min-w-0 break-words text-xl font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="focusable -m-1 rounded p-1 text-ink-muted hover:text-ink">
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** Asks for a name, for creating and renaming things. */
export function NameDialog({ title, label = "Name", initial = "", submit, onSubmit, onClose }: {
  title: string;
  label?: string;
  initial?: string;
  submit: string;
  onSubmit: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial);
  const save = () => {
    const next = name.trim();
    if (!next) return;
    if (next !== initial) onSubmit(next);
    onClose();
  };
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <Field label={label} required maxLength={255} autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit">{submit}</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** For actions that can't be undone. */
export function ConfirmDialog({ title, body, confirm, onConfirm, onClose }: {
  title: string;
  body: string;
  confirm: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog title={title} onClose={onClose}>
      <p className="text-ink-muted">{body}</p>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="danger" onClick={() => { onConfirm(); onClose(); }}>{confirm}</Button>
      </div>
    </Dialog>
  );
}

export function CloseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  );
}

// --- Select ---
export function Select({
  label,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <select
        className="focusable h-10 w-full rounded border border-line-strong bg-surface px-3 text-[15px] text-ink"
        {...rest}
      >
        {children}
      </select>
    </label>
  );
}

// --- A secret shown once ---
export function CopyField({ label, value }: { label: string; value: string }) {
  const { push } = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      push({ kind: "ok", text: "Copied." });
    } catch {
      push({ kind: "error", text: "Couldn't copy. Select the text and copy it yourself." });
    }
  };
  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <div className="flex gap-2">
        <input
          readOnly
          aria-label={label}
          value={value}
          onFocus={(e) => e.target.select()}
          className="focusable min-w-0 flex-1 rounded border border-line-strong bg-hover px-3 py-2 font-mono text-sm"
        />
        <Button variant="subtle" onClick={copy}>Copy</Button>
      </div>
    </div>
  );
}
