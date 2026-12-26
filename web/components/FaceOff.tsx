import type { CSSProperties } from "react";
import { sideBySide, stripeScale, teamBlock } from "@/lib/colors";
import type { TeamIdentity } from "@/lib/data";
import styles from "./FaceOff.module.css";
import { PageLink } from "./PageLink";
import { teamPath } from "./TeamLink";
import { HelmetSlash } from "./TeamTile";

type Side = {
  team: TeamIdentity;
  /** Shown before the game, when it is known. */
  record: string | null;
  /** Shown instead once the game is final. */
  points: number | null;
};

type Props = {
  away: Side;
  home: Side;
  /** At neither team's own stadium. */
  neutral: boolean;
  size: "big" | "medium" | "small";
};

/** About how long a name runs, counted in letters of the usual width. */
function lengthOf(name: string): number {
  const width = (letter: string) =>
    /[mw]/.test(letter) ? 1.6 : /[ijlrt]/.test(letter) ? 0.7 : 1;
  return [...name].reduce((length, letter) => length + width(letter), 0);
}

/** Two teams meeting at a slanted seam, away on the left, each half linked to the team's page. */
export function FaceOff({ away, home, neutral, size }: Props) {
  // Both names shrink together until the longer one fits beside the wider stripe
  const longest = Math.max(lengthOf(away.team.nickname), lengthOf(home.team.nickname));
  const widest = Math.max(stripeScale(away.team.colors), stripeScale(home.team.colors));
  return (
    <div
      className={styles.faceOff}
      data-size={size}
      style={{ "--longest": longest.toFixed(1), "--widest": widest } as CSSProperties}
    >
      <Half side={away} other={home} />
      <Half side={home} other={away} joiner={neutral ? "vs" : "at"} />
    </div>
  );
}

type HalfProps = {
  side: Side;
  other: Side;
  /** The word before the home team. */
  joiner?: "at" | "vs";
};

/** After the game only the winner keeps its color, so a list of results can be read at a glance. */
function Half({ side: { team, record, points }, other, joiner }: HalfProps) {
  const hasLost = (points ?? 0) < (other.points ?? 0);
  const { backgroundColor, color } = hasLost ? {} : teamBlock(team.colors);
  const city = team.name.slice(0, team.name.length - team.nickname.length).trim();
  return (
    <PageLink
      href={teamPath(team.slug)}
      className={styles.half}
      data-side={joiner ? "home" : "away"}
      style={{ color }}
    >
      <span className={styles.color} style={{ backgroundColor }}>
        {hasLost ? (
          <span className={styles.stripe} style={{ background: sideBySide(team.colors) }} />
        ) : (
          <HelmetSlash colors={team.colors} />
        )}
      </span>
      <span className={styles.name}>
        <span className={styles.city}>
          {joiner} <span className={styles.place}>{city}</span>{" "}
        </span>
        {team.nickname}
      </span>{" "}
      {points === null ? (
        record && <span className={styles.record}>{record}</span>
      ) : (
        <span className={styles.points}>{points}</span>
      )}
    </PageLink>
  );
}
