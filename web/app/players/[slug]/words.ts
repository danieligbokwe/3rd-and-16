import { groups, type Compared } from "@/lib/player-pages";
import { boardWith, GROUPS } from "@/lib/player-page-words";
import { hasNone, PLAYER_STATS } from "@/lib/player-stats";
import { listOf } from "@/lib/words";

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
    const level = rows
      .filter((row) => row.percentile === percentile)
      .map(({ stat }) => PLAYER_STATS[boardWith(group, stat)][stat]);
    const names = level.map(({ name }) => name);
    const rest = names.length - 2;
    const what = listOf(rest > 1 ? [...names.slice(0, 2), `${rest} more numbers`] : names);
    return { percentile, what, isLowBest: level.every(({ fewestIsBest }) => fewestIsBest) };
  };
  const telling = stats.filter(isTelling);
  return {
    best: pick(stats, Math.max(...stats.map(({ percentile }) => percentile))),
    worst: pick(telling, Math.min(...telling.map(({ percentile }) => percentile))),
  };
}

/**
 * The one thing to know, after the player's name: whichever of best and worst is further from the
 * middle. "beats 96% of regular quarterbacks in completion rate".
 */
export function standsOut(compare: Compared): string {
  const { best, worst } = bestAndWorst(compare);
  const people = GROUPS[compare.group].people;
  const all = `all ${groups[compare.group].size} regular ${people}`;
  // To lead in sack rate could mean the most sacks, so there the words are lowest and highest
  if (best.percentile - 50 >= 50 - worst.percentile) {
    if (best.percentile < 100) {
      return `beats ${best.percentile}% of regular ${people} in ${best.what}`;
    }
    return best.isLowBest ? `has the lowest ${best.what} of ${all}` : `leads ${all} in ${best.what}`;
  }
  if (worst.percentile > 0) {
    return `trails ${100 - worst.percentile}% of regular ${people} in ${worst.what}`;
  }
  return worst.isLowBest
    ? `has the highest ${worst.what} of ${all}`
    : `ranks last of ${all} in ${worst.what}`;
}
