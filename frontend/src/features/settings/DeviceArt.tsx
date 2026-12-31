const INK = "#12291e", CREAM = "#f5f0e1", ORANGE = "#f0653a", MUSTARD = "#f3b83a";

/** A phone, tablet or computer, whichever the browser says it is. */
export function DeviceArt({ userAgent, className = "" }: { userAgent: string | null; className?: string }) {
  const agent = userAgent ?? "";
  const tablet = /iPad|Tablet/.test(agent) || (/Android/.test(agent) && !/Mobile/.test(agent));
  const phone = !tablet && /iPhone|Android|Mobile/.test(agent);
  return (
    <svg viewBox="0 0 120 70" className={className} aria-hidden>
      {phone || tablet ? (
        <g transform={phone ? "translate(43 6)" : "translate(37 6)"}>
          <rect width={phone ? 34 : 46} height="58" rx="4" fill={INK} />
          <rect x="3" y="3" width={phone ? 28 : 40} height="52" rx="1.5" fill={CREAM} />
          <path d={phone ? "M3 55V41a14 14 0 0 1 28 0v14Z" : "M3 55V46a20 20 0 0 1 40 0v9Z"} fill={ORANGE} />
          <circle cx={phone ? 17 : 23} cy="15" r="6" fill={MUSTARD} />
        </g>
      ) : (
        <>
          <rect x="26" y="8" width="68" height="46" rx="3" fill={INK} />
          <rect x="30" y="12" width="60" height="38" fill={CREAM} />
          <path d="M30 50a19 19 0 0 1 38 0Z" fill={ORANGE} />
          <path d="M90 12v19A19 19 0 0 1 71 12Z" fill={MUSTARD} />
          <path d="M14 54h92l-5 8H19Z" fill={INK} />
        </>
      )}
    </svg>
  );
}
