import type { CSSProperties } from "react";
import { teamBlock, type TeamColor } from "@/lib/colors";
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

/** Stands in for the main color when a team's half has gone pale, so its stripe shows them all. */
const PALE: TeamColor = { name: "Pale", hex: "#ffffff" };

const lost = (side: Side, other: Side) => (side.points ?? 0) < (other.points ?? 0);

/**
 * Two teams meeting at a slanted seam, the away team on the left, each linked to its page.
 * After the game only the winner keeps its color, so a list of results can be read at a glance.
 */
export function FaceOff({ away, home, neutral, size }: Props) {
  const paint = (side: Side, other: Side) =>
    lost(side, other) ? undefined : teamBlock(side.team.colors);
  // Both names shrink together until the longer one fits its half
  const letters = Math.max(away.team.nickname.length, home.team.nickname.length);
  const fit = { "--letters": letters } as CSSProperties;

  return (
    <div className={styles.faceOff} data-size={size} style={{ ...paint(away, home), ...fit }}>
      <span className={styles.homeColor} style={paint(home, away)} />
      <Half side={away} hasLost={lost(away, home)} />
      <Half
        side={home}
        hasLost={lost(home, away)}
        joiner={neutral ? "vs" : "at"}
        color={paint(home, away)?.color}
      />
    </div>
  );
}

type HalfProps = {
  side: Side;
  hasLost: boolean;
  /** The word before the home team. */
  joiner?: "at" | "vs";
  color?: CSSProperties["color"];
};

function Half({ side: { team, record, points }, hasLost, joiner, color }: HalfProps) {
  const city = team.name.slice(0, team.name.length - team.nickname.length).trim();
  return (
    <PageLink
      href={teamPath(team.slug)}
      className={styles.half}
      data-side={joiner ? "home" : "away"}
      data-lost={hasLost}
      style={{ color }}
    >
      <HelmetSlash colors={hasLost ? [PALE, ...team.colors] : team.colors} />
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
