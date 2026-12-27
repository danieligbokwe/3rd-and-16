import type { TeamColor } from "@/lib/colors";
import { playerPath, splitName } from "@/lib/player-stats";
import { Jersey } from "./Jersey";
import { PageLink } from "./PageLink";
import { PlayerFace, type Face } from "./PlayerFace";
import styles from "./PlayerLink.module.css";

/** What a player needs to be shown and linked anywhere on the site. */
export type PlayerIdentity = Face & { slug: string; name: string };

type Props = {
  player: PlayerIdentity;
  colors: TeamColor[];
  /** Show the player's face instead of the small chip with the number, which keeps a list calm. */
  withFace?: boolean;
};

/** A player's number or face and their name, linked to their page. */
export function PlayerLink({ player, colors, withFace = false }: Props) {
  const { slug, name, number, position } = player;
  const { first, last } = splitName(name);
  return (
    <PageLink href={playerPath(slug)} className={styles.link}>
      {withFace ? (
        <PlayerFace player={player} colors={colors} />
      ) : (
        <Jersey number={number} position={position} colors={colors} />
      )}
      <span className={styles.name}>
        {first} <span>{last}</span>
      </span>
    </PageLink>
  );
}
