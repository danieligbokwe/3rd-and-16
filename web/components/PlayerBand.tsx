import type { ReactNode } from "react";
import { teamByCode } from "@/lib/data";
import { splitName } from "@/lib/player-stats";
import type { Player } from "@/lib/players";
import { jerseyBlock } from "./Jersey";
import { PlayerArt } from "./PlayerArt";
import styles from "./PlayerBand.module.css";

/** The full width of the page in a player's team colors: words on the left, art on the right. */
export function PlayerBand({ player, children }: { player: Player; children: ReactNode }) {
  const { colors } = teamByCode(player.team);
  return (
    <section className={styles.band} style={jerseyBlock(colors)}>
      <PlayerArt player={player} colors={colors} />
      <div className="wrap">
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
