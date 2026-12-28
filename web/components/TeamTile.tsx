import type { CSSProperties, ReactNode } from "react";
import { helmetBands, stripeScale, teamBlock, type TeamColor } from "@/lib/colors";
import type { TeamIdentity } from "@/lib/data";
import { PageLink } from "./PageLink";
import { teamPath } from "./TeamLink";
import styles from "./TeamTile.module.css";

/** The helmet stripe, slanted across a block of the team's main color. */
export function HelmetSlash({ colors }: { colors: TeamColor[] }) {
  return (
    <span
      className={styles.slash}
      style={{ "--scale": stripeScale(colors) } as CSSProperties}
      aria-hidden="true"
    >
      {helmetBands(colors).map(({ hex, width }, i) => (
        <span key={i} style={{ background: hex, flexGrow: width }} />
      ))}
    </span>
  );
}

type Props = { team: TeamIdentity; children?: ReactNode };

/** A team as a solid block of its colors, linked to its page. */
export function TeamTile({ team, children }: Props) {
  return (
    <PageLink
      href={teamPath(team.slug)}
      className={`lit ${styles.tile}`}
      style={teamBlock(team.colors)}
    >
      <HelmetSlash colors={team.colors} />
      <span className={styles.words}>
        <span className={styles.name}>{team.nickname}</span>
        {children && <span className={styles.note}>{children}</span>}
      </span>
    </PageLink>
  );
}
