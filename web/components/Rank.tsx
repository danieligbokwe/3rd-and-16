import { teamBlock, type TeamColor } from "@/lib/colors";
import { ordinal } from "@/lib/words";
import styles from "./Rank.module.css";

/** Ranks this good are marked in the team's color. */
export const STRONG_RANK = 5;

/** A league rank, "3rd". The best ones wear the team's color. */
export function Rank({ rank, colors }: { rank: number; colors: TeamColor[] }) {
  const isStrong = rank <= STRONG_RANK;
  return (
    <span
      className={styles.rank}
      data-strong={isStrong}
      style={isStrong ? teamBlock(colors) : undefined}
    >
      {ordinal(rank)}
    </span>
  );
}
