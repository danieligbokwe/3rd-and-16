import type { TeamColor } from "@/lib/colors";
import { Jersey } from "./Jersey";
import styles from "./PlayerFace.module.css";

/** What it takes to show a player's face, or the number that stands in for it. */
export type Face = {
  /** The address of the small photo. Null without one. */
  face: string | null;
  number: number | null;
  /** Worn instead when there is no number in the data. */
  position: string;
};

type Props = {
  player: Face;
  colors: TeamColor[];
  /** What the photo shows. Leave it out where the player's name stands beside it. */
  alt?: string;
};

/**
 * A player's photo, whole and with nothing over it (D-023), loaded once a visitor gets near it.
 * Without one it is the jersey number on the team's color, in the same size and shape, so that rows
 * and cards stay even. The place it sits in sets --face, its width.
 */
export function PlayerFace({ player: { face, number, position }, colors, alt = "" }: Props) {
  return (
    <span className={styles.face}>
      {face ? (
        // eslint-disable-next-line @next/next/no-img-element -- it is already the right size
        <img src={face} alt={alt} width="360" height="300" loading="lazy" />
      ) : (
        <Jersey number={number} position={position} colors={colors} />
      )}
    </span>
  );
}
