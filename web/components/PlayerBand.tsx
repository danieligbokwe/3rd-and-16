import type { ReactNode } from "react";
import { teamBlock } from "@/lib/colors";
import { teamByCode } from "@/lib/data";
import { splitName } from "@/lib/player-words";
import type { Player } from "@/lib/players";
import { BigNumber } from "./Jersey";
import styles from "./PlayerBand.module.css";
import { HelmetSlash } from "./TeamTile";

/** The full width of the page in a player's team colors, with a giant jersey number. */
export function PlayerBand({ player, children }: { player: Player; children: ReactNode }) {
  const { colors } = teamByCode(player.team);
  return (
    <section className={styles.band} style={teamBlock(colors)}>
      <div className={`wrap ${styles.inside}`}>
        <HelmetSlash colors={colors} />
        <BigNumber number={player.number} position={player.position} colors={colors} />
        <div className={styles.words}>{children}</div>
      </div>
    </section>
  );
}

/** The page's heading: a player's name, then an ending that makes it a sentence, if there is one. */
export function BandHeading({ name, children }: { name: string; children?: ReactNode }) {
  const { first, last } = splitName(name);
  return (
    <h1 className={styles.heading}>
      {first && <span className={styles.first}>{first} </span>}
      <span className={styles.last}>{last} </span>
      {children && <span className={styles.finding}>{children}</span>}
    </h1>
  );
}
