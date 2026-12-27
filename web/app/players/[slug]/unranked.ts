import { GROUPS } from "@/lib/player-page-words";
import { pageOf } from "@/lib/player-pages";
import { PLAYER_STATS } from "@/lib/player-stats";
import { amount, minimumWords } from "@/lib/player-words";
import { boardByKey, mainBoard, type Player } from "@/lib/players";

// Most players are on none of the site's lists. Their pages show the season without places in the
// league, and these are the sentences that say why (D-026).

/** After the player's name: "has 114 throws so far. The ranking starts at 196". */
export function tooFewWords(player: Player): string {
  const short = pageOf(player).not_compared;
  if (!short || short.has === null) return "is not on a leaderboard yet";
  const { group, stat, has, needs } = short;
  if (stat === "snap_share") {
    return `has played ${has}% of the team’s defensive snaps. Comparisons start at ${needs}%`;
  }
  const plays = PLAYER_STATS[GROUPS[group].board][stat].label.toLowerCase();
  return `has ${has ? amount(has, plays) : `no ${plays}`} so far. The ranking starts at ${needs}`;
}

/** Under the numbers, where others read what their ranks mean. */
export function noPlacesWords(player: Player): string {
  const board = mainBoard(player);
  const { minimum } = boardByKey(board);
  return minimum
    ? `Places in the league start at ${minimumWords(board, minimum)}.`
    : "Places in the league are for players in the top 25 in at least one of these numbers.";
}
