import type { CSSProperties } from "react";
import { helmetBands, stripeScale, type TeamColor } from "@/lib/colors";
import { photoOf, photoPath } from "@/lib/photos";
import type { Player } from "@/lib/players";
import styles from "./PlayerArt.module.css";

/**
 * The art in a player's band: the helmet stripe, and past it the player's photo with the jersey
 * number in front of the stripe. Without a photo the number is giant and takes its place.
 * Every size and place is decided here, so the words beside it do not depend on what it shows.
 */
export function PlayerArt({ player, colors }: { player: Player; colors: TeamColor[] }) {
  const photo = photoOf(player);
  // One player has no number in the data and wears the letters of their position
  const number = player.number ?? player.position;
  return (
    <div className={styles.art} style={{ "--scale": stripeScale(colors) } as CSSProperties}>
      <div className={styles.panel}>
        <div className={styles.slant}>
          <span className={styles.stripe} aria-hidden="true">
            {helmetBands(colors).map(({ hex, width }, i) => (
              <span key={i} style={{ background: hex, flexGrow: width }} />
            ))}
          </span>
          <span className={styles.window} data-photo={Boolean(photo)}>
            {photo && (
              // eslint-disable-next-line @next/next/no-img-element -- it is already the right size
              <img src={photoPath(player)} alt={photo.alt} fetchPriority="high" />
            )}
          </span>
        </div>
        {!photo && (
          <div aria-hidden="true">
            <span className={styles.echo}>{number}</span>
            <span
              className={styles.giant}
              style={{ "--digits": String(number).length } as CSSProperties}
              data-letters={player.number === null}
              data-number={number}
            >
              {number}
            </span>
          </div>
        )}
      </div>
      {photo && (
        <span className={styles.number} aria-hidden="true">
          {number}
        </span>
      )}
    </div>
  );
}

/** Who took the photo, for the pages that show it. Nothing where there is none. */
export function PhotoCredit({ player }: { player: Player }) {
  const photo = photoOf(player);
  if (!photo) return null;
  return (
    <p className={styles.credit}>
      Photo: <a href={photo.page}>{photo.by}</a>, <a href={photo.licensePage}>{photo.license}</a>,
      cropped
    </p>
  );
}
