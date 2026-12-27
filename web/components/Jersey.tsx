import type { CSSProperties } from "react";
import { stripeScale, teamBlock, type TeamColor } from "@/lib/colors";
import styles from "./Jersey.module.css";
import { HelmetSlash } from "./TeamTile";

type Props = {
  number: number | null;
  /** Worn instead when there is no number in the data. */
  position: string;
  colors: TeamColor[];
};

/** A block in the team's main color with the stripe on it. A wider one pushes the number aside. */
export function jerseyBlock(colors: TeamColor[]): CSSProperties {
  return { ...teamBlock(colors), "--scale": stripeScale(colors) } as CSSProperties;
}

/**
 * A player's number on a patch of the team's main color, with the helmet stripe beside it. It is a
 * chip beside a name in a list, or it stands in for a photo. The name says the same in words.
 */
export function Jersey({ number, position, colors }: Props) {
  return (
    <span className={styles.patch} style={jerseyBlock(colors)} aria-hidden="true">
      <span className={styles.number} data-letters={number === null}>
        {number ?? position}
      </span>
      <HelmetSlash colors={colors} />
    </span>
  );
}

/**
 * The same number, giant, for a block that is already in the team's color. As on a real jersey, it
 * has a trim in another of the team's colors, which also tells it apart from a stat.
 */
export function BigNumber({ number, position, colors }: Props) {
  const { backgroundColor: block, color } = teamBlock(colors);
  const trim = colors.find(({ hex }) => hex !== block && hex !== color)?.hex ?? block;
  return (
    <span className={styles.big} data-letters={number === null} aria-hidden="true">
      {/* A copy behind it, outlined in the color of the block, parts it from the stripe */}
      <span style={{ WebkitTextStrokeColor: block }}>{number ?? position}</span>
      <span style={{ WebkitTextStrokeColor: trim }}>{number ?? position}</span>
    </span>
  );
}
