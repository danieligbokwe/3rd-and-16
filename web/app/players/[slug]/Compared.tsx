import type { CSSProperties } from "react";
import { season, throughWeek } from "@/lib/data";
import { boardWith, GROUPS } from "@/lib/player-page-words";
import { groups, type Compared as Comparison, type NotCompared } from "@/lib/player-pages";
import { PLAYER_STATS, splitName, wholeNumber } from "@/lib/player-stats";
import { minimumWords } from "@/lib/player-words";
import { boardByKey, mainBoard, type Player } from "@/lib/players";
import styles from "./Compared.module.css";
import { Meanings } from "./Meanings";
import { bigNumber } from "./numbers";
import page from "./page.module.css";

const SNAPS = groups.LB.minimum.at_least;
/** Where a bar's number goes: inside its end, unless the bar is too short or the line is there. */
const placeOf = (percentile: number) =>
  percentile < 24 ? "after" : percentile > 50 && percentile < 69 ? "after-on-phones" : "inside";

/** Why a player is not compared with anyone. */
function reason(player: Player, missing: NotCompared | null): string {
  const { name } = player;
  if (!missing) {
    // Most of these have a role on special teams there, and a few a mix of rusher and linebacker
    return mainBoard(player) === "defense"
      ? `Defenders are compared by where they line up, and the league’s tracking data does not place ${name} in any of our groups.`
      : `${name} does not play a position we compare.`;
  }
  const { group, stat, has, needs } = missing;
  const { people, board } = GROUPS[group];
  if (stat !== "snap_share") {
    const plays = PLAYER_STATS[board][stat].label.toLowerCase();
    return `It takes at least ${wholeNumber(needs)} ${plays} to be compared with other ${people}, and ${name} has ${has}.`;
  }
  const rule = `It takes ${needs}% of the team’s defensive snaps this season to be compared with other ${people}, and missed games count.`;
  return has === null
    ? `${rule} The source has no snap count for ${name}.`
    : `${rule} ${name} has ${has.toFixed(1)}%.`;
}

/** "with at least 196 throws". */
function minimumOf({ group }: Comparison): string {
  const { board } = GROUPS[group];
  const { minimum } = boardByKey(board);
  return minimum
    ? `with at least ${minimumWords(board, minimum)}`
    : `with at least ${SNAPS}% of their team’s defensive snaps, missed games included`;
}

export const comparedTitle = (compare: Comparison | null) =>
  `Compared with other ${compare ? GROUPS[compare.group].people : "players"}`;

/** Where a player stands in the group at their position, one bar for each number. */
export function Compared({
  player,
  compare,
  missing,
}: {
  player: Player;
  compare: Comparison | null;
  missing: NotCompared | null;
}) {
  if (!compare) return <p className={`card ${styles.reason}`}>{reason(player, missing)}</p>;

  const { last } = splitName(player.name);
  const { people, board: main } = GROUPS[compare.group];
  const playsBothWays = main === "defense" && Object.keys(player.boards).length > 1;
  // The groups go by where someone lines up, and some safeties cover the slot receiver
  const isListedSafety = compare.group === "CB" && ["FS", "SS", "S", "SAF"].includes(player.position);
  return (
    <>
      <p className={page.note}>
        How many of the other {groups[compare.group].size - 1} {people} {last} beats, {season} through
        week {throughWeek}. The group is everyone {minimumOf(compare)}. The yellow line is the middle
        of it, and being level counts as half.
        {playsBothWays && ` ${last} also plays on offense, but is compared as a defender.`}
        {isListedSafety && ` ${last} is listed as a safety, but lines up mostly as a cornerback.`}
      </p>
      <div className="card">
        <ul className={styles.stats}>
          {compare.stats.map(({ stat, value, percentile }) => {
            const board = boardWith(compare.group, stat);
            return (
              <li key={stat}>
                <span>{PLAYER_STATS[board][stat].label}</span>
                <b>{bigNumber(board, stat, value)}</b>
                <span
                  className={styles.track}
                  style={{ "--at": `${percentile}%` } as CSSProperties}
                  data-number={placeOf(percentile)}
                >
                  <span />
                  <strong>
                    <span className="sr-only">ahead of </span>
                    {percentile}%
                  </strong>
                </span>
              </li>
            );
          })}
        </ul>
        <Meanings items={compare.stats.map(({ stat }) => [boardWith(compare.group, stat), stat])} />
      </div>
    </>
  );
}
