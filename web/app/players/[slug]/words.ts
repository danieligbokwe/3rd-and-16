import { boardWith, GROUPS } from "@/lib/player-page-words";
import { groups, pageOf, type Compared } from "@/lib/player-pages";
import { formatStat, hasNone, PLAYER_STATS, rankedIn } from "@/lib/player-stats";
import { boards, mainBoard, players, type Player } from "@/lib/players";
import { listOf, ordinal } from "@/lib/words";
import { tooFewWords } from "./unranked";

/**
 * Fewer plays than this say little: one long touchdown or one interception decides the average.
 * Below it, a part of the field or a split is drawn as unsure, and a side job gets one line.
 */
export const ENOUGH_PLAYS = 10;

/** A place in the league worth opening a page with. */
const TOP_TEN = 10;
/**
 * Beating this percent of the regulars at the position is something a player does well. A tie
 * counts as half here, so the share in the sentence can be lower.
 */
const TWO_IN_THREE = 67;

/** What a player ranks best in across the league. Several numbers can share that rank. */
function bestRank(player: Player) {
  const listed = boards.filter((board) => board.players.includes(player)).map(({ key }) => key);
  const ranked = (listed.length ? listed : [mainBoard(player)]).flatMap((board) =>
    Object.entries(player.boards[board]!.stats)
      // Being thrown to a lot is not something to be best at, and neither is having none
      .filter(
        ([stat, { value, rank }]) =>
          rank !== null && !PLAYER_STATS[board][stat].isWorkload && !hasNone(board, stat, value),
      )
      .map(([stat, { value, rank }]) => ({ board, stat, value, rank: rank! })),
  );
  const rank = Math.min(...ranked.map((row) => row.rank));
  return { rank, best: ranked.filter((row) => row.rank === rank) };
}

/** "ranks 3rd in the league in rushing touchdowns, with 13", or "shares 3rd place" with others. */
function rankWords(player: Player, { rank, best }: ReturnType<typeof bestRank>): string {
  if (!best.length) return tooFewWords(player);

  const labels = (some: typeof best) =>
    listOf(some.map(({ board, stat }) => rankedIn(board, stat)));
  // "9 sacks" in a sentence, though a table says 9.0
  const only = ([one, ...more]: typeof best) =>
    more.length ? "" : `, with ${formatStat(one.board, one.stat, one.value).replace(/\.0$/, "")}`;

  const isShared = ({ board, stat }: (typeof best)[number]) =>
    players.some((other) => other !== player && other.boards[board]?.stats[stat]?.rank === rank);
  const alone = best.filter((one) => !isShared(one));
  const shared = best.filter(isShared);
  if (rank > 1) {
    // A place held alone says more than one shared with others
    const named = (alone.length ? alone : shared).slice(0, 2);
    const place = alone.length ? `ranks ${ordinal(rank)}` : `shares ${ordinal(rank)} place`;
    return `${place} in the league in ${labels(named)}${only(named)}`;
  }
  const claims = [
    alone.length && `leads the league in ${labels(alone)}`,
    shared.length && `shares the ${alone.length ? "" : "league "}lead in ${labels(shared)}`,
  ].filter(Boolean);
  return `${claims.join(", and ")}${only(best)}`;
}

/** What a player has done best and worst of the numbers their position is compared on. */
function bestAndWorst({ group, stats }: Compared) {
  // Most linemen have no interceptions. Being one of them is not what a player is worst at
  const isTelling = ({ stat, value, percentile }: Compared["stats"][number]) =>
    percentile < 25 || !hasNone(boardWith(group, stat), stat, value);
  const pick = (rows: Compared["stats"], percentile: number, by: "beats" | "trails") => {
    // Several numbers can share a percentile. The sentence names those with the largest real share
    const same = rows.filter((row) => row.percentile === percentile);
    const share = Math.max(...same.map((row) => row[by]));
    const level = same
      .filter((row) => row[by] === share)
      .map(({ stat }) => PLAYER_STATS[boardWith(group, stat)][stat]);
    const names = level.map(({ name }) => name);
    // A long list is cut short
    const rest = names.length - 2;
    const what = listOf(rest > 1 ? [...names.slice(0, 2), `${rest} more numbers`] : names);
    const isLowBest = level.every(({ fewestIsBest }) => fewestIsBest);
    return { percentile, share, what, isLowBest };
  };
  const telling = stats.filter(isTelling);
  return {
    best: pick(stats, Math.max(...stats.map(({ percentile }) => percentile)), "beats"),
    worst: pick(telling, Math.min(...telling.map(({ percentile }) => percentile)), "trails"),
  };
}

/**
 * The one thing to know, after the player's name. What a player does well comes first: a league
 * lead, the best of the position, a place in the league's top ten, or beating two in three at the
 * position. With none of those it is whichever number is furthest from the middle, good or bad.
 */
export function finding(player: Player): string {
  const { compare } = pageOf(player);
  const ranked = bestRank(player);
  if (!compare || ranked.rank === 1) return rankWords(player, ranked);

  const { best, worst } = bestAndWorst(compare);
  if (best.percentile < 100 && ranked.rank <= TOP_TEN) return rankWords(player, ranked);

  const { people } = GROUPS[compare.group];
  const all = `all ${groups[compare.group].size} regular ${people}`;
  // To lead in sack rate could mean the most sacks, so there the words are lowest and highest
  if (best.percentile >= TWO_IN_THREE || best.percentile - 50 >= 50 - worst.percentile) {
    if (best.percentile < 100) {
      return `beats ${best.share}% of regular ${people} in ${best.what}`;
    }
    return best.isLowBest ? `has the lowest ${best.what} of ${all}` : `leads ${all} in ${best.what}`;
  }
  if (worst.percentile > 0) {
    return `trails ${worst.share}% of regular ${people} in ${worst.what}`;
  }
  return worst.isLowBest
    ? `has the highest ${worst.what} of ${all}`
    : `ranks last of ${all} in ${worst.what}`;
}
