import type { CSSProperties } from "react";
import { helmetBands, type TeamColor } from "@/lib/colors";
import { photoPath, type Photo } from "@/lib/photos";
import type { Player } from "@/lib/players";
import styles from "./PlayerArt.module.css";

type Props = { player: Player; colors: TeamColor[] };

/** The bands of the helmet stripe, for a parent that lays them out. */
const Bands = ({ colors }: { colors: TeamColor[] }) =>
  helmetBands(colors).map(({ hex, width }, i) => (
    <span key={i} style={{ background: hex, flexGrow: width }} />
  ));

/** What a player wears. One player has no number in the data and wears the letters of their position. */
export const jerseyNumber = ({ number, position }: Player) => number ?? position;

/**
 * Behind the photo in a player's band: a light, and the helmet stripe that keeps it apart from the
 * words. Without a photo the jersey number stands in that light, giant.
 */
export function PlayerArt({ player, colors, hasPhoto }: Props & { hasPhoto: boolean }) {
  const number = jerseyNumber(player);
  return (
    <div className={styles.art} data-photo={hasPhoto} aria-hidden="true">
      <div className={styles.slant}>
        <span className={styles.stripe}>
          <Bands colors={colors} />
        </span>
        <span className={styles.light}>
          {!hasPhoto && <span className={styles.echo}>{number}</span>}
        </span>
      </div>
      {!hasPhoto && (
        <span
          className={styles.giant}
          style={{ "--digits": String(number).length } as CSSProperties}
          data-letters={player.number === null}
          data-number={number}
        >
          {number}
        </span>
      )}
    </div>
  );
}

/** The player's photo, whole: nothing lies over it and nothing is cut off (D-023). */
export function PlayerPhoto({ player, colors, photo }: Props & { photo: Photo }) {
  return (
    <div className={styles.photo}>
      {/* eslint-disable-next-line @next/next/no-img-element -- it is already the right size */}
      <img src={photoPath(player)} alt={photo.alt} width="1020" height="850" fetchPriority="high" />
      <span className={styles.bar} aria-hidden="true">
        <Bands colors={colors} />
      </span>
    </div>
  );
}

/** Who took the photo, and what its license allows. */
export function PhotoCredit({ photo }: { photo: Photo }) {
  return (
    <p className={styles.credit}>
      Photo: <a href={photo.page}>{photo.by}</a>, <a href={photo.licensePage}>{photo.license}</a>,
      cropped
    </p>
  );
}
