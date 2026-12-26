import type { CSSProperties } from "react";

export type TeamColor = { name: string; hex: string };

/** How bright a color looks, from 0 (black) to 1 (white). The WCAG formula. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** White text when it has 4.5 to 1 contrast, otherwise black. One of the two always passes. */
function textOn(hex: string): "#ffffff" | "#000000" {
  return 1.05 / (luminance(hex) + 0.05) >= 4.5 ? "#ffffff" : "#000000";
}

/** Flat bands of color, each with a relative width. The hard stops mean nothing fades. */
function bands(direction: string, parts: [hex: string, width: number][]): string {
  const total = parts.reduce((sum, [, width]) => sum + width, 0);
  let from = 0;
  const stops = parts.map(([hex, width]) => {
    const start = from;
    from += (width / total) * 100;
    return `${hex} ${start}% ${from}%`;
  });
  return `linear-gradient(${direction}, ${stops.join(", ")})`;
}

/** All of a team's colors side by side in equal bands (D-011). */
export function sideBySide(colors: TeamColor[]): string {
  return bands(
    "to right",
    colors.map(({ hex }) => [hex, 1]),
  );
}

/**
 * The stripe down the middle of a helmet: the other colors, mirrored, as in gold, white, gold.
 * With only one other color, the main one shows through between two bands of it.
 */
export function helmetBands(colors: TeamColor[]): string[] {
  const [main, ...others] = colors.map(({ hex }) => hex);
  if (others.length === 1) return [others[0], main, others[0]];
  return [...others, ...others.slice(0, -1).reverse()];
}

/** The main color with the helmet stripe running along the middle. */
export function striped(colors: TeamColor[]): string {
  const main = colors[0].hex;
  const stripe = helmetBands(colors);
  // The stripe takes 40% of the height, however many colors are in it
  return bands("to bottom", [
    [main, 30],
    ...stripe.map((hex): [string, number] => [hex, 40 / stripe.length]),
    [main, 30],
  ]);
}

/** Colors for a block of page in the team's main color. */
export function teamBlock(colors: TeamColor[]): CSSProperties {
  const main = colors[0].hex;
  return { backgroundColor: main, color: textOn(main) };
}
