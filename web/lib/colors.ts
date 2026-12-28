import type { CSSProperties } from "react";

export type TeamColor = {
  name: string;
  hex: string;
  /** Percent of the team's look. Only on teams where bands of equal width would mislead (D-016). */
  share?: number;
};

/** How bright a color looks, from 0 (black) to 1 (white). The WCAG formula. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** One color seen through a tint of another. A strength of 0.2 lets 80% of the first through. */
function through(tint: string, strength: number, color: string): string {
  const mixed = [1, 3, 5].map((start) => {
    const [top, under] = [tint, color].map((hex) => parseInt(hex.slice(start, start + 2), 16));
    return Math.round(top * strength + under * (1 - strength));
  });
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

/** Whether text in one color can be read on the other: 4.5 to 1 contrast. */
function isReadable(text: string, background: string): boolean {
  const [dark, light] = [luminance(text), luminance(background)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05) >= 4.5;
}

/** A band of color. Its width is relative to the bands beside it. */
type Band = { hex: string; width: number };

const toBand = ({ hex, share = 1 }: TeamColor): Band => ({ hex, width: share });

/** Flat bands of color. The hard stops mean nothing fades. */
function drawBands(direction: string, bands: Band[]): string {
  const total = bands.reduce((sum, { width }) => sum + width, 0);
  let from = 0;
  const stops = bands.map(({ hex, width }) => {
    const start = from;
    from += (width / total) * 100;
    return `${hex} ${start}% ${from}%`;
  });
  return `linear-gradient(${direction}, ${stops.join(", ")})`;
}

/** All of a team's colors side by side (D-011). */
export function sideBySide(colors: TeamColor[]): string {
  return drawBands("to right", colors.map(toBand));
}

/**
 * The stripe down the middle of a helmet: the other colors, mirrored, as in gold, white, gold.
 * With only one other color, the main one shows through between two bands of it.
 */
export function helmetBands(colors: TeamColor[]): Band[] {
  const [main, ...others] = colors.map(toBand);
  if (others.length === 1) return [others[0], main, others[0]];
  return [...others, ...others.slice(0, -1).reverse()];
}

/** Percent of a team's block that the stripe takes, however many colors are in it. */
const STRIPE = 40;
function stripeSize([main]: TeamColor[]): number {
  return main.share ? 100 - main.share : STRIPE;
}

/** How many times wider than usual a team's stripe is. */
export function stripeScale(colors: TeamColor[]): number {
  return stripeSize(colors) / STRIPE;
}

/** The main color with the helmet stripe running along the middle. "to right" is for upright bars. */
export function striped(colors: TeamColor[], direction = "to bottom"): string {
  const stripe = helmetBands(colors);
  const total = stripe.reduce((sum, { width }) => sum + width, 0);
  const size = stripeSize(colors);
  const edge = { hex: colors[0].hex, width: (100 - size) / 2 };
  return drawBands(direction, [
    edge,
    ...stripe.map(({ hex, width }) => ({ hex, width: (width / total) * size })),
    edge,
  ]);
}

/**
 * Colors for a block of page in the team's main color. The text is white if that can be read, or
 * else the team's own dark color, or black. Shading on the block goes toward --away, the opposite
 * of the text, so the words only get easier to read.
 */
export function teamBlock(colors: TeamColor[]): CSSProperties {
  const main = colors[0].hex;
  const choices = ["#ffffff", ...colors.map(({ hex }) => hex), "#000000"];
  const color = choices.find((hex) => isReadable(hex, main))!;
  const away = luminance(color) > luminance(main) ? "#000" : "#fff";
  return { backgroundColor: main, color, "--away": away } as CSSProperties;
}

/**
 * What a page needs to be lit in a team's color (D-019), as settings for its styles: the main color,
 * the words on it, one that stands out, and clear glass that the words can still be read on.
 */
export function teamLight(colors: TeamColor[]): CSSProperties {
  const block = teamBlock(colors) as Record<string, string>;
  const { backgroundColor: team, color: ink, "--away": away } = block;
  const trim = colors.find(({ hex }) => hex !== team && hex !== ink)?.hex ?? ink;
  const hasWhiteInk = ink === "#ffffff";
  const near = hasWhiteInk ? "#ffffff" : "#000000";
  // Clear glass takes a tint of the words' own color, or of the opposite if that is too close
  const strength = hasWhiteInk ? 0.16 : 0.1;
  const isClear = isReadable(ink, through(near, strength, team));
  return {
    "--team": team,
    "--ink": ink,
    "--trim": trim,
    "--away": away,
    // Bright colors take little of either: much white turns orange pink, and much black, brown
    "--away-share": hasWhiteInk ? "34%" : "15%",
    "--black-share": hasWhiteInk ? "46%" : "20%",
    "--clear": `color-mix(in srgb, ${isClear ? near : away} ${isClear ? strength * 100 : 20}%, transparent)`,
    "--clear-edge": `color-mix(in srgb, ${near} 34%, transparent)`,
  } as CSSProperties;
}
