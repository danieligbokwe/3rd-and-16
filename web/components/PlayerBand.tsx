import type { CSSProperties, ReactNode } from "react";
import { teamLight } from "@/lib/colors";
import { teamByCode } from "@/lib/data";
import { photoOf } from "@/lib/photos";
import { splitName } from "@/lib/player-stats";
import type { Player } from "@/lib/players";
import { PhotoCredit, PlayerArt } from "./PlayerArt";
import styles from "./PlayerBand.module.css";

type Props = {
  player: Player;
  children: ReactNode;
  /** Leaves room at the bottom for cards that hang over the edge. The page then shows the credit. */
  hasCards?: boolean;
};

/** The full width of the page in a player's team colors, lit: words on the left, art on the right. */
export function PlayerBand({ player, children, hasCards = false }: Props) {
  const { colors } = teamByCode(player.team);
  return (
    <section
      className={styles.band}
      style={teamLight(colors)}
      data-cards={hasCards}
      data-photo={Boolean(photoOf(player))}
    >
      <PlayerArt player={player} colors={colors} />
      <div className="wrap">
        <div className={styles.plate}>{children}</div>
        {!hasCards && (
          <div className={styles.credit}>
            <PhotoCredit player={player} />
          </div>
        )}
      </div>
    </section>
  );
}

type HeadingProps = { name: string; nickname?: string; children?: ReactNode };

/** The page's heading: a player's name, then an ending that makes it a sentence, if there is one. */
export function BandHeading({ name, nickname, children }: HeadingProps) {
  const { first, last } = splitName(name);
  return (
    <h1 className={styles.heading} style={{ "--letters": last.length } as CSSProperties}>
      {first && (
        <span className={styles.first}>
          {first} {nickname && <span className={styles.nickname}>“{nickname}”</span>}{" "}
        </span>
      )}
      <span className={styles.last}>{last} </span>
      {children && <span className={styles.finding}>{children}</span>}
    </h1>
  );
}
