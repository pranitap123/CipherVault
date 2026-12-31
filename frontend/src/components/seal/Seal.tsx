import { hexToBytes, paletteFor, tileOf, type Palette } from "./tiles";

export function Tile({ byte, palette, x, y, delay }: { byte: number; palette: Palette; x: number; y: number; delay?: number }) {
  const { shape, back, front } = tileOf(byte, palette);
  return (
    <g transform={`translate(${x * 10} ${y * 10})`}>
      {/* Snapped to whole pixels, so no seam shows between neighbours. */}
      <rect width="10" height="10" fill={back} shapeRendering="crispEdges" />
      <path
        key={byte}
        d={shape}
        fill={front}
        className={delay === undefined ? "tile" : "tile tile-in"}
        style={{ animationDelay: `${delay ?? 0}ms`, transitionDelay: `${(x + y) * 25}ms` }}
      />
    </g>
  );
}

/**
 * A file's 16-byte authentication tag, drawn as a picture. Files from before
 * version 2 have no tag and get a blank grid. Decorative: always sits next to
 * the file's name.
 */
export function Seal({ tag, palette, animate, className = "" }: {
  tag: string | null;
  /** Pass one to keep the colours steady while the tag changes. */
  palette?: Palette;
  animate?: boolean;
  className?: string;
}) {
  const bytes = tag ? hexToBytes(tag) : null;
  const colours = palette ?? paletteFor(bytes ?? []);
  return (
    <svg viewBox="0 0 40 40" className={`block aspect-square ${className}`} aria-hidden>
      {bytes
        ? bytes.map((byte, i) => (
            <Tile key={i} byte={byte} palette={colours} x={i % 4} y={Math.floor(i / 4)} delay={animate ? i * 30 : undefined} />
          ))
        : <BlankTiles filled={0} />}
    </svg>
  );
}

function BlankTiles({ filled }: { filled: number }) {
  return Array.from({ length: 16 }, (_, i) => (
    <rect
      key={i}
      x={(i % 4) * 10 + 0.5}
      y={Math.floor(i / 4) * 10 + 0.5}
      width="9"
      height="9"
      className={i < filled ? "fill-accent" : "fill-subtle"}
    />
  ));
}

/** Fills one square at a time, then gives way to the real seal. */
export function SealProgress({ fraction, className = "" }: { fraction: number; className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={`block aspect-square ${className}`} aria-hidden>
      <BlankTiles filled={Math.round(fraction * 16)} />
    </svg>
  );
}
