import type { CSSProperties, ReactNode } from "react";
import { stripeScale, teamLight } from "@/lib/colors";
import { teamByCode } from "@/lib/data";
import { photoOf } from "@/lib/photos";
import { splitName } from "@/lib/player-stats";
import type { Player } from "@/lib/players";
import { jerseyNumber, PhotoCredit, PlayerArt, PlayerPhoto } from "./PlayerArt";
import styles from "./PlayerBand.module.css";

type Props = {
  player: Player;
  children: ReactNode;
  /** Leaves room at the bottom for cards that hang over the edge. The page then shows the credit. */
  hasCards?: boolean;
};

/**
 * The full width of the page in a player's team colors: the photo or the jersey number on one side of
 * the helmet stripe, and the words in the shade on the other. On a phone the words come below.
 */
export function PlayerBand({ player, children, hasCards = false }: Props) {
  const { colors } = teamByCode(player.team);
  const hasPhoto = Boolean(photoOf(player));
  return (
    <section
      className={styles.band}
      style={{ ...teamLight(colors), "--scale": stripeScale(colors) } as CSSProperties}
      data-cards={hasCards}
      data-photo={hasPhoto}
    >
      <PlayerArt player={player} colors={colors} />
      <div className="wrap">
        <PlayerPhoto player={player} colors={colors} />
        <div className={styles.plate}>
          {hasPhoto && (
            <span className={styles.number} aria-hidden="true">
              {jerseyNumber(player)}
            </span>
          )}
          {children}
          {!hasCards && (
            <div className={styles.credit}>
              <PhotoCredit player={player} />
            </div>
          )}
        </div>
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
