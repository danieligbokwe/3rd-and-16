import type { CSSProperties } from "react";
import { striped, type TeamColor } from "@/lib/colors";
import { season, teamByCode, throughWeek } from "@/lib/data";
import { boardWith, GROUPS } from "@/lib/player-page-words";
import { groups, type Compared as Comparison } from "@/lib/player-pages";
import { formatStat, PLAYER_STATS, splitName } from "@/lib/player-stats";
import { minimumWords, positionPeople } from "@/lib/player-words";
import { boardByKey, mainBoard, type Player } from "@/lib/players";
import styles from "./Compared.module.css";
import { Meanings } from "./Meanings";

const SNAPS = groups.LB.minimum.at_least;

/** Why a player is not compared with anyone. */
function reason(player: Player): string {
  const board = mainBoard(player);
  const { minimum } = boardByKey(board);
  const people = positionPeople(player.position);
  if (minimum) {
    const has = player.boards[board]!.stats[minimum.stat].value ?? 0;
    return has < minimum.now
      ? `It takes at least ${minimumWords(board, minimum)} to be compared with other ${people}, and ${player.name} has ${has}.`
      : `${player.name} does not play a position we compare.`;
  }
  // Close enough to tell: games count the same here, though teams play more snaps in some
  const snaps = player.weeks.reduce((sum, { snap_share }) => sum + (snap_share ?? 0), 0);
  return snaps / teamByCode(player.team).games.length < SNAPS!
    ? `It takes ${SNAPS}% of the team’s defensive snaps this season to be compared with other ${people}, and missed games count. ${player.name} is below that.`
    : `The source does not say where ${player.name} lines up, so there is nobody to compare with.`;
}

/** "29 quarterbacks with at least 196 throws". */
function groupWords({ group }: Comparison): string {
  const { people, board } = GROUPS[group];
  const { minimum } = boardByKey(board);
  const least = minimum
    ? `with at least ${minimumWords(board, minimum)}`
    : `who played at least ${SNAPS}% of their team’s defensive snaps, missed games included`;
  return `${groups[group].size} ${people} ${least}`;
}

export const comparedTitle = (compare: Comparison | null) =>
  compare ? `Against other ${GROUPS[compare.group].people}` : "Against others at the position";

/** Where a player stands in the group at their position, one bar for each number. */
export function Compared({
  player,
  compare,
  colors,
}: {
  player: Player;
  compare: Comparison | null;
  colors: TeamColor[];
}) {
  if (!compare) return <p className={styles.reason}>{reason(player)}</p>;

  const { last } = splitName(player.name);
  const playsBothWays =
    GROUPS[compare.group].board === "defense" && Object.keys(player.boards).length > 1;
  return (
    <>
      <p className={styles.about}>
        {groupWords(compare)}. A bar shows how many of the others {last} is ahead of, and the yellow
        line is the middle of the group.
        {playsBothWays && ` ${last} also plays on offense, but is compared as a defender.`}
      </p>
      <table className={styles.table}>
        <caption>
          {season} regular season, through week {throughWeek}. Being level with someone counts as
          half.
        </caption>
        <thead>
          <tr>
            <th scope="col">Stat</th>
            <th scope="col">Season</th>
            <th scope="col">
              Ahead of
              <span className={styles.half} aria-hidden="true">
                50%
              </span>
            </th>
          </tr>
        </thead>
        <tbody>
          {compare.stats.map(({ stat, value, percentile }) => {
            const board = boardWith(compare.group, stat);
            return (
              <tr key={stat}>
                <th scope="row">{PLAYER_STATS[board][stat].label}</th>
                <td>{formatStat(board, stat, value).replace(/^(\d+)\.0$/, "$1")}</td>
                <td>
                  <span className={styles.percent}>{percentile}%</span>
                  <span
                    className={styles.track}
                    style={{ "--at": percentile } as CSSProperties}
                    aria-hidden="true"
                  >
                    <span style={{ background: striped(colors) }} />
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Meanings items={compare.stats.map(({ stat }) => [boardWith(compare.group, stat), stat])} />
    </>
  );
}
