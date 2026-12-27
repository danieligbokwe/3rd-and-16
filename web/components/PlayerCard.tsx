import type { ReactNode } from "react";
import { striped } from "@/lib/colors";
import type { TeamIdentity } from "@/lib/data";
import { playerPath, splitName } from "@/lib/player-stats";
import { PageLink } from "./PageLink";
import styles from "./PlayerCard.module.css";
import { PlayerFace } from "./PlayerFace";
import type { PlayerIdentity } from "./PlayerLink";

type Props = {
  player: PlayerIdentity;
  colors: TeamIdentity["colors"];
  /** What the photo shows, on a page that is about the photos. The name says who it is. */
  alt?: string;
  /** What there is to say about the player, under the name. */
  children: ReactNode;
};

/** A player's whole photo on a card, over the helmet stripe. All of it opens the player's page. */
export function PlayerCard({ player, colors, alt, children }: Props) {
  const { first, last } = splitName(player.name);
  return (
    <div className={styles.card}>
      <PlayerFace player={player} colors={colors} alt={alt} />
      <span className={styles.stripe} style={{ background: striped(colors) }} />
      <div className={styles.words}>
        <PageLink className={styles.name} href={playerPath(player.slug)}>
          <span>{first}</span> {last}
        </PageLink>
        {children}
      </div>
    </div>
  );
}
