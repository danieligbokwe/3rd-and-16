import { Fragment } from "react";
import { PageLink } from "@/components/PageLink";
import { playerPath } from "@/lib/player-stats";
import type { Player } from "@/lib/players";
import styles from "./page.module.css";

/** Early in a season half the league can be level with one sack. */
const MOST = 4;

type Props = {
  /** Everyone with as much as the last player shown who did not fit. */
  players: Player[];
  /** What the last player shown has. */
  value: string;
};

/** Under a short list: "Level with 28: Dak Prescott". Nothing where nobody is. */
export function Level({ players, value }: Props) {
  if (!players.length) return null;
  const others = players.length - MOST;
  return (
    <p className={styles.level}>
      Level with {value}:{" "}
      {players.slice(0, MOST).map(({ id, slug, name }, i) => (
        <Fragment key={id}>
          {i > 0 && ", "}
          <PageLink href={playerPath(slug)}>{name}</PageLink>
        </Fragment>
      ))}
      {others > 0 && ` and ${others} more`}
    </p>
  );
}
