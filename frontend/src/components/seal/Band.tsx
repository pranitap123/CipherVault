import type { ReactNode } from "react";
import { TileField } from "./TileField";
import { PALETTES } from "./tiles";

const LOOKS = {
  mustard: { block: "bg-block-mustard text-cipher", palette: PALETTES[4] },
  blue: { block: "bg-block-blue text-block-cream", palette: PALETTES[2] },
  mint: { block: "bg-block-mint text-cipher", palette: PALETTES[5] },
  pink: { block: "bg-block-pink text-cipher", palette: PALETTES[3] },
  dark: { block: "bg-cipher text-cipher-ink", palette: PALETTES[0] },
};

/** A block of colour that opens a page or section, with tiles down its right side. */
export function Band({ look, children }: { look: keyof typeof LOOKS; children: ReactNode }) {
  const { block, palette } = LOOKS[look];
  return (
    <div className={`grid overflow-hidden rounded-md sm:grid-cols-[1fr_minmax(9rem,32%)] ${block}`}>
      <div className="p-6 sm:p-8">{children}</div>
      <div className="relative h-16 sm:h-auto">
        <TileField columns={5} rows={3} palette={palette} className="absolute inset-0 h-full w-full" />
      </div>
    </div>
  );
}
