import { teamByCode, throughWeek } from "@/lib/data";
import { PLAYER_STATS, type BoardKey } from "@/lib/player-stats";
import { gameStat } from "@/lib/player-words";
import type { Player, PlayerGame } from "@/lib/players";
import { PLAYS, shownBoards } from "./parts";
import type { Choice, Week } from "./WeekByWeek";

/** What a visitor can put on the chart for the player's main job, in this order. */
const CHOICES: Record<BoardKey, string[]> = {
  passing: ["epa_per_play", "yards", "touchdowns", "interceptions", "sacks_taken"],
  rushing: ["epa_per_carry", "yards", "touchdowns", "carries"],
  receiving: ["epa_per_target", "yards", "catches", "touchdowns", "targets"],
  defense: [
    "tackles",
    "sacks",
    "tackles_for_loss",
    "qb_hits",
    "passes_defended",
    "interceptions",
    "forced_fumbles",
  ],
};

/** And for something else they do regularly. */
const MORE_CHOICES: Record<BoardKey, string[]> = {
  passing: ["yards"],
  rushing: ["yards"],
  receiving: ["yards", "catches"],
  defense: ["tackles"],
};

const isAverage = (board: BoardKey, stat: string) => PLAYER_STATS[board][stat].format === "points";

/** Every week of the season so far, with a gap where the player had no game. */
export function weeksOf(player: Player): Week[] {
  const inWeek = new Map(player.weeks.map((game) => [game.week, game]));
  let team = player.weeks[0].team;
  return Array.from({ length: throughWeek }, (_, i): Week => {
    const week = i + 1;
    const game = inWeek.get(week);
    if (!game) {
      const teamPlayed = teamByCode(team).games.some((one) => one.week === week);
      return { week, label: teamPlayed ? "Did not play" : "Bye" };
    }
    team = game.team;
    const { nickname } = teamByCode(game.opponent);
    return {
      week,
      label: `${game.home ? "vs" : "at"} ${game.opponent}`,
      where: `${game.home ? "against" : "at"} the ${nickname}`,
      ...(team !== player.team && { team }),
    };
  });
}

/** One number from one game. No throws means no passing yards, but not zero points per throw. */
function valueIn(game: PlayerGame | undefined, board: BoardKey, stat: string): number | null {
  if (!game) return null;
  return game[board]?.[stat] ?? (isAverage(board, stat) ? null : 0);
}

/** Every number the chart can show, week by week, with what it usually is for this player. */
export function choicesFor(player: Player): Choice[] {
  const games = Array.from({ length: throughWeek }, (_, i) =>
    player.weeks.find(({ week }) => week === i + 1),
  );
  const choices = shownBoards(player).flatMap((board, i) =>
    (i === 0 ? CHOICES : MORE_CHOICES)[board].map((stat): Choice => {
      const { value } = player.boards[board]!.stats[stat];
      const { label, name } = PLAYER_STATS[board][stat];
      const plays = PLAYS[board];
      return {
        key: `${board}-${stat.replaceAll("_", "-")}`,
        board,
        stat,
        label: i === 0 ? label.replaceAll("\u00a0", " ") : name[0].toUpperCase() + name.slice(1),
        values: games.map((game) => valueIn(game, board, stat)),
        average: isAverage(board, stat) ? value : (value ?? 0) / player.games,
        ...(isAverage(board, stat) &&
          plays && { plays: games.map((game) => valueIn(game, board, plays) ?? 0) }),
      };
    }),
  );
  // Defenders have such different jobs that each opens with what they rank best in
  const { board, stat } = gameStat(player);
  const isFirst = (choice: Choice) =>
    board === "defense" && choice.board === board && choice.stat === stat;
  return (
    choices
      // Fifteen weeks of no interceptions is not worth a chart
      .filter((choice) => isFirst(choice) || choice.values.some(Boolean))
      .sort((a, b) => Number(isFirst(b)) - Number(isFirst(a)))
  );
}
