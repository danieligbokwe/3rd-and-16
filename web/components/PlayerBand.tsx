import type { CSSProperties, ReactNode } from "react";
import { stripeScale, teamLight } from "@/lib/colors";
import { teamByCode } from "@/lib/data";
import type { Photo } from "@/lib/photos";
import { splitName } from "@/lib/player-stats";
import type { Player } from "@/lib/players";
import { jerseyNumber, PlayerArt, PlayerPhoto } from "./PlayerArt";
import styles from "./PlayerBand.module.css";

type Props = {
  player: Player;
  children: ReactNode;
  /** Only a player's own page has one, and shows its credit further down (D-025). */
  photo?: Photo;
  /** Leaves room at the bottom for cards that hang over the edge. */
  hasCards?: boolean;
};

/**
 * The full width of the page in a player's team colors: the photo or the jersey number on one side of
 * the helmet stripe, and the words in the shade on the other. On a phone the words come below.
 */
export function PlayerBand({ player, children, photo, hasCards = false }: Props) {
  const { colors } = teamByCode(player.team);
  return (
    <section
      className={styles.band}
      style={{ ...teamLight(colors), "--scale": stripeScale(colors) } as CSSProperties}
      data-cards={hasCards}
      data-photo={Boolean(photo)}
    >
      <PlayerArt player={player} colors={colors} hasPhoto={Boolean(photo)} />
      <div className="wrap">
        {photo && <PlayerPhoto colors={colors} player={player} photo={photo} />}
        <div className={styles.plate}>
          {photo && (
            <span className={styles.number} aria-hidden="true">
              {jerseyNumber(player)}
            </span>
          )}
          {children}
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
