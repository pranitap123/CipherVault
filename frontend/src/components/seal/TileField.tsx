import { useState } from "react";
import { Tile } from "./Seal";
import { randomByte, type Palette } from "./tiles";

/** A wall of random tiles. They change under the pointer. */
export function TileField({ columns, rows, palette, className = "" }: {
  columns: number;
  rows: number;
  palette: Palette;
  className?: string;
}) {
  const [bytes, setBytes] = useState(() => Array.from({ length: columns * rows }, randomByte));
  const change = (index: number) => setBytes((prev) => prev.map((byte, i) => (i === index ? randomByte() : byte)));
  return (
    <svg
      viewBox={`0 0 ${columns * 10} ${rows * 10}`}
      preserveAspectRatio="xMidYMid slice"
      className={`block ${className}`}
      aria-hidden
    >
      {bytes.map((byte, i) => (
        <g key={i} onPointerEnter={() => change(i)}>
          <Tile byte={byte} palette={palette} x={i % columns} y={Math.floor(i / columns)} delay={0} />
        </g>
      ))}
    </svg>
  );
}
