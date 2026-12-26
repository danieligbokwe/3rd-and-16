import { groups, type Compared } from "@/lib/player-pages";
import { boardWith, GROUPS } from "@/lib/player-page-words";
import { hasNone, PLAYER_STATS } from "@/lib/player-stats";
import { listOf } from "@/lib/player-words";

/**
 * Fewer plays than this say little: one long touchdown or one interception decides the average.
 * Below it, a part of the field or a split is drawn as unsure, and a side job gets one line.
 */
export const ENOUGH_PLAYS = 10;

/** What a player has done best and worst of the numbers their position is compared on. */
function bestAndWorst({ group, stats }: Compared) {
  // Most linemen have no interceptions. Being one of them is not what a player is worst at
  const isTelling = ({ stat, value, percentile }: Compared["stats"][number]) =>
    percentile < 25 || !hasNone(boardWith(group, stat), stat, value);
  const pick = (rows: Compared["stats"], percentile: number) => {
    // Several numbers can share a percentile. A long list is cut short
    const names = rows
      .filter((row) => row.percentile === percentile)
      .map(({ stat }) => PLAYER_STATS[boardWith(group, stat)][stat].name);
    const rest = names.length - 2;
    const what = listOf(rest > 1 ? [...names.slice(0, 2), `${rest} more numbers`] : names);
    return { percentile, what };
  };
  const telling = stats.filter(isTelling);
  return {
    best: pick(stats, Math.max(...stats.map(({ percentile }) => percentile))),
    worst: pick(telling, Math.min(...telling.map(({ percentile }) => percentile))),
  };
}

/**
 * The one thing to know, after the player's name: whichever of best and worst is further from the
 * middle. "is ahead of 96% of regular quarterbacks in completion rate".
 */
export function standsOut(compare: Compared): string {
  const { best, worst } = bestAndWorst(compare);
  const people = GROUPS[compare.group].people;
  const all = `all ${groups[compare.group].size} regular ${people}`;
  if (best.percentile - 50 >= 50 - worst.percentile) {
    return best.percentile === 100
      ? `leads ${all} in ${best.what}`
      : `is ahead of ${best.percentile}% of regular ${people} in ${best.what}`;
  }
  return worst.percentile === 0
    ? `is last of ${all} in ${worst.what}`
    : `is behind ${100 - worst.percentile}% of regular ${people} in ${worst.what}`;
}

/** Both ends, for the comparison itself: "best in sack rate, ahead of 96%, and worst in ...". */
export function rangeWords(compare: Compared): string {
  const { best, worst } = bestAndWorst(compare);
  const ahead = (percentile: number) =>
    percentile === 100
      ? "ahead of everyone"
      : percentile === 0
        ? "behind everyone"
        : `ahead of ${percentile}%`;
  return (
    `best in ${best.what}, ${ahead(best.percentile)}, ` +
    `and worst in ${worst.what}, ${worst.percentile > 50 ? "still " : ""}${ahead(worst.percentile)}`
  );
}
