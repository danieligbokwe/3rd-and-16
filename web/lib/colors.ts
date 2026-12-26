import type { CSSProperties } from "react";

export type TeamColor = {
  name: string;
  hex: string;
  /** On a team's first color only: how to draw a team that a plain helmet stripe does not suit. */
  pattern?: "tiger" | "panel";
};

/** How bright a color looks, from 0 (black) to 1 (white). The WCAG formula. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Whether text in one color can be read on the other: 4.5 to 1 contrast. */
function isReadable(text: string, background: string): boolean {
  const [dark, light] = [luminance(text), luminance(background)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05) >= 4.5;
}

type Band = [hex: string, width: number];

/** Flat bands of color. The hard stops mean nothing fades. */
function bands(direction: string, parts: Band[], repeatEvery?: number): string {
  const total = parts.reduce((sum, [, width]) => sum + width, 0);
  const [size, unit] = repeatEvery ? [repeatEvery, "px"] : [100, "%"];
  let from = 0;
  const stops = parts.map(([hex, width]) => {
    const start = from;
    from += (width / total) * size;
    return `${hex} ${start}${unit} ${from}${unit}`;
  });
  return `${repeatEvery ? "repeating-" : ""}linear-gradient(${direction}, ${stops.join(", ")})`;
}

/** Slanted stripes, thick and thin, repeated over and over. */
function tigerStripes([orange, black, white]: string[], repeatEvery: number): string {
  const stripes: Band[] = [
    [orange, 10],
    [black, 4],
    [white, 1],
    [orange, 5],
    [black, 2],
  ];
  return bands("108deg", stripes, repeatEvery);
}

/** All of a team's colors side by side (D-011), in equal bands unless it has its own pattern. */
export function sideBySide(colors: TeamColor[]): string {
  const hexes = colors.map(({ hex }) => hex);
  const [main, second, third] = hexes;
  if (colors[0].pattern === "tiger") return tigerStripes(hexes, 11);
  if (colors[0].pattern === "panel") {
    return bands("to right", [
      [main, 40],
      [third, 15],
      [second, 45],
    ]);
  }
  return bands(
    "to right",
    hexes.map((hex) => [hex, 1]),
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
  const { hex: main, pattern } = colors[0];
  if (pattern === "tiger") return tigerStripes(colors.map(({ hex }) => hex), 24);
  const stripe = helmetBands(colors);
  // The stripe takes 40% of the height, however many colors are in it. A panel team wears more of
  // its second color, so it takes 60%
  const height = pattern === "panel" ? 60 : 40;
  const edge = (100 - height) / 2;
  return bands("to bottom", [
    [main, edge],
    ...stripe.map((hex): Band => [hex, height / stripe.length]),
    [main, edge],
  ]);
}

/**
 * Colors for a block of page in the team's main color. The text is white if that can be read, or
 * else the team's own dark color, or black.
 */
export function teamBlock(colors: TeamColor[]): CSSProperties {
  const main = colors[0].hex;
  const choices = ["#ffffff", ...colors.map(({ hex }) => hex), "#000000"];
  return { backgroundColor: main, color: choices.find((hex) => isReadable(hex, main)) };
}
