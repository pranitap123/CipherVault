/** One byte becomes one tile: the high four bits pick the shape, the low four the colours. */

const COLOURS = {
  deep: "#12291e",
  forest: "#1b7050",
  mint: "#b5dcc4",
  cream: "#f5f0e1",
  orange: "#f0653a",
  mustard: "#f3b83a",
  blue: "#2f49b5",
  pink: "#f3bccb",
};
const { deep, forest, mint, cream, orange, mustard, blue, pink } = COLOURS;

export type Palette = readonly [string, string, string, string];
export const PALETTES: readonly Palette[] = [
  [deep, mint, orange, cream],
  [forest, mustard, cream, deep],
  [blue, pink, cream, orange],
  [orange, cream, deep, pink],
  [mustard, blue, cream, deep],
  [mint, forest, pink, deep],
];

// Each is drawn in a 10 by 10 square.
export const SHAPES = [
  "M0 0H10A10 10 0 0 1 0 10Z",
  "M10 0V10A10 10 0 0 1 0 0Z",
  "M10 10H0A10 10 0 0 1 10 0Z",
  "M0 10V0A10 10 0 0 1 10 10Z",
  "M0 0H10L0 10Z",
  "M0 0H10V10Z",
  "M10 0V10H0Z",
  "M0 0L10 10H0Z",
  "M5 0A5 5 0 0 1 5 10A5 5 0 0 1 5 0Z",
  "M0 0H10A5 5 0 0 1 0 0Z",
  "M0 10A5 5 0 0 1 10 10Z",
  "M0 0H5V10H0Z",
  "M0 0H10V5H0Z",
  "M2.5 2.5H7.5V7.5H2.5Z",
  "M5 0A5 5 0 0 1 5 10A5 5 0 0 1 5 0ZM5 2.5A2.5 2.5 0 0 0 5 7.5A2.5 2.5 0 0 0 5 2.5Z",
  "M0 0A10 10 0 0 1 10 10A10 10 0 0 1 0 0Z",
];

export function tileOf(byte: number, palette: Palette) {
  const low = byte & 15;
  const back = low & 3;
  // Offset by 1 to 3, so the shape never disappears into its background.
  const front = (back + 1 + ((low >> 2) % 3)) % 4;
  return { shape: SHAPES[byte >> 4], back: palette[back], front: palette[front] };
}

export const hexToBytes = (hex: string) => Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));
export const paletteFor = (bytes: ArrayLike<number>) => PALETTES[(bytes[0] ?? 0) % PALETTES.length];
export const randomByte = () => Math.floor(Math.random() * 256);
