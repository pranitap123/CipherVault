import { Tile } from "./Seal";
import { hexToBytes, paletteFor } from "./tiles";

/** A round picture made from an account's id. Round and coarser, so it can't be taken for a file's seal. */
export function PersonTile({ id, className = "" }: { id: string; className?: string }) {
  const bytes = hexToBytes(id.replaceAll("-", "")).slice(-4);
  return (
    <svg viewBox="0 0 20 20" className={`block shrink-0 rounded-full ${className}`} aria-hidden>
      {bytes.map((byte, i) => (
        <Tile key={i} byte={byte} palette={paletteFor(bytes)} x={i % 2} y={Math.floor(i / 2)} />
      ))}
    </svg>
  );
}
