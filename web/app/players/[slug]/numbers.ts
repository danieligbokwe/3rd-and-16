import { formatStat, PLAYER_STATS, type BoardKey } from "@/lib/player-stats";
import type { PlayerGame } from "@/lib/players";

type Numbers = Record<string, number | null>;

/** Rates the file has for this season only. The numbers beside them give the rest. */
const RATES: Record<string, { of: string; per: string; times: number }> = {
  completion_rate: { of: "completions", per: "attempts", times: 100 },
  yards_per_attempt: { of: "yards", per: "attempts", times: 1 },
  yards_per_carry: { of: "yards", per: "carries", times: 1 },
  yards_per_catch: { of: "yards", per: "catches", times: 1 },
};

/** One number of a game or a season. Null when nobody recorded it, or there is nothing to divide. */
export function numberIn(numbers: Numbers | undefined, stat: string): number | null {
  if (!numbers) return null;
  if (!RATES[stat]) return numbers[stat] ?? null;
  const { of, per, times } = RATES[stat];
  const [top, bottom] = [numbers[of], numbers[per]];
  return top === null || !bottom ? null : (top / bottom) * times;
}

/** Whether a stat adds up from game to game. The others are averages of something. */
export const isCounted = (board: BoardKey, stat: string) =>
  ["count", "half"].includes(PLAYER_STATS[board][stat].format);

/** One number of a game. On a day without a throw that is zero yards, but no yards per throw. */
export function numberFrom(game: PlayerGame, board: BoardKey, stat: string): number | null {
  return !game[board] && isCounted(board, stat) ? 0 : numberIn(game[board], stat);
}

/**
 * A number on its own, outside a column. Whole sacks need no decimal there. Someone without a catch
 * has no yards per catch, which is a dash, because "Not available" does not fit on a phone's card.
 */
export function bigNumber(board: BoardKey, stat: string, value: number | null): string {
  if (value === null) return "–";
  return PLAYER_STATS[board][stat].format === "half"
    ? String(value)
    : formatStat(board, stat, value);
}

/** A nought or a dash, which is written lighter so the numbers that matter stand out. */
export const isNothing = (text: string) => /^([0.]+|–|0 of 0)$/.test(text);
