import { teamBlock, type TeamColor } from "@/lib/colors";
import styles from "./Jersey.module.css";
import { HelmetSlash } from "./TeamTile";

type Props = {
  number: number | null;
  /** Worn instead when there is no number in the data. */
  position: string;
  colors: TeamColor[];
};

/**
 * A player's number on a patch of the team's main color, with the helmet stripe beside it.
 * It stands in for a photo wherever a player's name appears, and the name says the same in words.
 */
export function Jersey({ number, position, colors }: Props) {
  return (
    <span className={styles.patch} style={teamBlock(colors)} aria-hidden="true">
      <span className={styles.number} data-letters={number === null}>
        {number ?? position}
      </span>
      <HelmetSlash colors={colors} />
    </span>
  );
}

/** The same number, giant, for a block that is already in the team's color. */
export function BigNumber({ number, position, colors }: Props) {
  return (
    <span
      className={styles.big}
      data-letters={number === null}
      // The outline is the color of the block, which parts the number from the stripe behind it
      style={{ WebkitTextStrokeColor: colors[0].hex }}
      aria-hidden="true"
    >
      {number ?? position}
    </span>
  );
}
