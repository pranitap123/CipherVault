/** Nine bytes, one of them out of place: the thing CipherVault exists to notice. */
export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2.5 text-[17px] font-semibold tracking-tight">
      <svg width="23" height="21" viewBox="0 0 24 22" aria-hidden>
        <path
          fill="currentColor"
          d="M0 0h6v6H0zM8 0h6v6H8zM16 0h6v6h-6zM0 8h6v6H0zM8 8h6v6H8zM0 16h6v6H0zM8 16h6v6H8zM16 16h6v6h-6z"
        />
        <path fill="#e8602c" d="M18 8h6v6h-6z" />
      </svg>
      CipherVault
    </span>
  );
}
