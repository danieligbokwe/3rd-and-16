import type { ReactNode } from "react";
import { helmetBands, teamBlock, type TeamColor } from "@/lib/colors";
import type { TeamIdentity } from "@/lib/data";
import { PageLink } from "./PageLink";
import { teamPath } from "./TeamLink";
import styles from "./TeamTile.module.css";

/** The helmet stripe, slanted across a block of the team's main color, or the team's own pattern. */
export function HelmetSlash({ colors }: { colors: TeamColor[] }) {
  const [{ pattern }, second, third] = colors;
  if (pattern === "tiger") return <TigerStripes black={second.hex} white={third.hex} />;
  if (pattern === "panel") {
    return (
      <span
        className={styles.panel}
        style={{ backgroundColor: second.hex, borderColor: third.hex }}
        aria-hidden="true"
      />
    );
  }
  return (
    <span className={styles.slash} aria-hidden="true">
      {helmetBands(colors).map((hex, i) => (
        <span key={i} style={{ background: hex }} />
      ))}
    </span>
  );
}

/** Tapered stripes reaching in from the top and bottom, some with a white edge. */
function TigerStripes({ black, white }: { black: string; white: string }) {
  return (
    <svg className={styles.tiger} viewBox="0 0 120 60" preserveAspectRatio="none" aria-hidden="true">
      <g fill={black}>
        <path d="M14 0C17 14 24 26 38 35C31 24 29 11 29 0z" />
        <path d="M44 0C46 11 52 20 62 27C57 18 55 9 55 0z" />
        <path d="M68 0C70 16 78 30 94 40C86 27 83 13 83 0z" />
        <path d="M98 0C100 10 106 19 116 25C111 17 109 8 109 0z" />
        <path d="M30 60C30 50 25 42 15 36C21 44 21 53 20 60z" />
        <path d="M62 60C62 47 56 36 43 28C51 39 50 50 49 60z" />
        <path d="M88 60C88 51 83 44 74 39C79 46 79 54 78 60z" />
        <path d="M120 60V48C116 42 110 37 101 32C108 41 108 51 107 60z" />
      </g>
      <g fill={white}>
        <path d="M29 0C29 11 31 24 38 35C33 25 32 11 32 0z" />
        <path d="M83 0C83 13 86 27 94 40C88 28 86 13 86 0z" />
        <path d="M49 60C50 50 51 39 43 28C48 39 47 51 46 60z" />
      </g>
    </svg>
  );
}

type Props = { team: TeamIdentity; children?: ReactNode };

/** A team as a solid block of its colors, linked to its page. */
export function TeamTile({ team, children }: Props) {
  return (
    <PageLink href={teamPath(team.slug)} className={styles.tile} style={teamBlock(team.colors)}>
      <HelmetSlash colors={team.colors} />
      <span className={styles.words}>
        <span className={styles.name}>{team.nickname}</span>
        {children && <span className={styles.note}>{children}</span>}
      </span>
    </PageLink>
  );
}
