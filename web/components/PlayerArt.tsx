import type { TeamColor } from "@/lib/colors";
import type { Player } from "@/lib/players";
import { BigNumber } from "./Jersey";
import styles from "./PlayerArt.module.css";
import { HelmetSlash } from "./TeamTile";

/**
 * The right side of a player's band: the helmet stripe with a giant jersey number in front of it.
 * Its size and place are decided here, so the picture can change without touching the words.
 */
export function PlayerArt({ player, colors }: { player: Player; colors: TeamColor[] }) {
  return (
    <div className={styles.art} aria-hidden="true">
      <div className={styles.stage}>
        <HelmetSlash colors={colors} />
        <BigNumber number={player.number} position={player.position} colors={colors} />
      </div>
    </div>
  );
}
