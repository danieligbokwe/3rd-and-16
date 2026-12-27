import type { TeamColor } from "@/lib/colors";
import { playerPath, splitName } from "@/lib/player-stats";
import { Jersey } from "./Jersey";
import { PageLink } from "./PageLink";
import styles from "./PlayerLink.module.css";

/** What a player needs to be shown and linked anywhere on the site. */
export type PlayerIdentity = {
  slug: string;
  name: string;
  number: number | null;
  /** Worn instead when there is no number in the data. */
  position: string;
};

type Props = { player: PlayerIdentity; colors: TeamColor[] };

/** A player's number and name, linked to their page. */
export function PlayerLink({ player: { slug, name, number, position }, colors }: Props) {
  const { first, last } = splitName(name);
  return (
    <PageLink href={playerPath(slug)} className={styles.link}>
      <Jersey number={number} position={position} colors={colors} />
      <span className={styles.name}>
        {first} <span>{last}</span>
      </span>
    </PageLink>
  );
}
