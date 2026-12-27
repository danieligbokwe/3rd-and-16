import { PageLink } from "@/components/PageLink";
import { striped } from "@/lib/colors";
import type { TeamIdentity } from "@/lib/data";
import { photoOf, smallPhotoPath } from "@/lib/photos";
import { playerPath, splitName } from "@/lib/player-stats";
import type { Player } from "@/lib/players";
import styles from "./PhotoCard.module.css";

type Props = { player: Player; colors: TeamIdentity["colors"] };

/** A player's whole photo over the helmet stripe, with its credit. The card opens the player's page. */
export function PhotoCard({ player, colors }: Props) {
  const { alt, by, page, license, licensePage } = photoOf(player)!;
  const { first, last } = splitName(player.name);
  return (
    <div className={styles.card}>
      {/* eslint-disable-next-line @next/next/no-img-element -- it is already the right size */}
      <img src={smallPhotoPath(player)} alt={alt} width="360" height="300" loading="lazy" />
      <span className={styles.stripe} style={{ background: striped(colors) }} />
      <div className={styles.words}>
        <PageLink className={styles.name} href={playerPath(player.slug)}>
          <span>{first}</span> {last}
        </PageLink>
        <p className={styles.credit}>
          <a href={page}>{by}</a> <a href={licensePage}>{license}</a>
        </p>
      </div>
    </div>
  );
}
