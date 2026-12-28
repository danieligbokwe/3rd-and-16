import { teamLight } from "@/lib/colors";
import { teamByCode, throughWeek } from "@/lib/data";
import { formatStat, PLAYER_STATS, type BoardKey } from "@/lib/player-stats";
import { gameLines, gameStat, resultWords } from "@/lib/player-words";
import { mainBoard, type Player } from "@/lib/players";
import { count, ordinal } from "@/lib/words";
import { bigNumber, isCounted, numberFrom } from "./numbers";
import { shownBoards } from "./parts";
import type { Choice, Week } from "./WeekByWeek";

/** What a visitor can put on the chart for the player's main job, in this order. */
const CHOICES: Record<BoardKey, string[]> = {
  passing: [
    "yards",
    "touchdowns",
    "completion_rate",
    "epa_per_play",
    "interceptions",
    "sacks_taken",
  ],
  rushing: ["yards", "touchdowns", "yards_per_carry", "epa_per_carry", "carries"],
  receiving: ["yards", "catches", "touchdowns", "epa_per_target", "targets"],
  defense: [
    "tackles",
    "sacks",
    "interceptions",
    "passes_defended",
    "tackles_for_loss",
    "qb_hits",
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

/** Every week of the season so far, with a gap where the player had no game. */
export function weeksOf(player: Player): Week[] {
  const inWeek = new Map(player.weeks.map((game) => [game.week, game]));
  let team = player.weeks[0].team;
  return Array.from({ length: throughWeek }, (_, i): Week => {
    const week = i + 1;
    const game = inWeek.get(week);
    if (!game) {
      const teamPlayed = teamByCode(team).games.some((one) => one.week === week);
      return { week, gap: teamPlayed ? "Did not play" : "Bye" };
    }
    team = game.team;
    const { nickname } = teamByCode(game.opponent);
    // The unseen characters around the dash keep a score on one line
    const result = resultWords(game).replace("–", "\u2060–\u2060");
    return {
      week,
      game: {
        opponent: `${game.home ? "" : "@"}${game.opponent}`,
        title: `${game.home ? "against" : "at"} the ${nickname}, ${result[0].toLowerCase()}${result.slice(1)}`,
        line: gameLines(player, game, { board: mainBoard(player), stat: "" }).join(". "),
      },
      // Someone traded wears the colors of the day
      ...(team !== player.team && { light: teamLight(teamByCode(team).colors) }),
    };
  });
}

/** For someone traded this season: "Weeks 1 to 9 with the Raiders", in that team's colors. */
export function earlierTeams({ weeks, team: now }: Player) {
  const codes = [...new Set(weeks.map(({ team }) => team))].filter((code) => code !== now);
  return codes.map((code) => {
    const { nickname, colors } = teamByCode(code);
    const games = weeks.filter(({ team }) => team === code).map(({ week }) => week);
    const [first, last] = [games[0], games[games.length - 1]];
    const when = first === last ? `Week ${first}` : `Weeks ${first} to ${last}`;
    return { words: `${when} with the ${nickname}`, light: teamLight(colors) };
  });
}

/** "Best of 14 games", "Tied for 3rd best of 14 games". */
function placeWords(values: number[], value: number, board: BoardKey, stat: string): string {
  const { fewestIsBest, isWorkload } = PLAYER_STATS[board][stat];
  const [best, worst] = fewestIsBest
    ? ["Fewest", "Most"]
    : isWorkload || isCounted(board, stat)
      ? ["Most", "Fewest"]
      : ["Best", "Worst"];
  const better = values.filter((one) => (fewestIsBest ? one < value : one > value)).length;
  const level = values.filter((one) => one === value).length;
  const word =
    better === 0
      ? best
      : better + level === values.length
        ? worst
        : `${ordinal(better + 1)} ${best.toLowerCase()}`;
  const words = level > 1 ? `Tied for ${word[0].toLowerCase()}${word.slice(1)}` : word;
  return `${words} of ${count(values.length, "game")}`;
}

/** Every number the chart can show, week by week, with what it usually is for this player. */
export function choicesFor(player: Player): Choice[] {
  const games = Array.from({ length: throughWeek }, (_, i) =>
    player.weeks.find(({ week }) => week === i + 1),
  );
  const first = gameStat(player);

  function choiceOf(board: BoardKey, stat: string, isMain: boolean): Choice {
    const { value: season } = player.boards[board]!.stats[stat];
    const { label, name, fewestIsBest } = PLAYER_STATS[board][stat];
    const values = games.map((game) => (game ? numberFrom(game, board, stat) : null));
    const known = values.filter((value) => value !== null);
    const best = known.length ? (fewestIsBest ? Math.min : Math.max)(...known) : null;

    const usual = isCounted(board, stat) ? (season ?? 0) / player.games : season;
    // 115 yards a game, but 0.4 sacks
    const usualText = (value: number) =>
      isCounted(board, stat) ? value.toFixed(value < 20 ? 1 : 0) : formatStat(board, stat, value);
    return {
      key: `${board}-${stat.replaceAll("_", "-")}`,
      label: isMain ? label.replaceAll("\u00a0", " ") : name[0].toUpperCase() + name.slice(1),
      average: usual === null ? null : { value: usual, text: usualText(usual) },
      best: values.indexOf(best) + 1,
      games: values.map(
        (value) =>
          value !== null && {
            value,
            text: bigNumber(board, stat, value),
            place: placeWords(known, value, board, stat),
          },
      ),
    };
  }

  return shownBoards(player)
    .flatMap((board, i) =>
      (i === 0 ? CHOICES : MORE_CHOICES)[board].map((stat) => ({ board, stat, isMain: i === 0 })),
    )
    .sort((a, b) => Number(isFirst(b)) - Number(isFirst(a)))
    .map(({ board, stat, isMain }) => choiceOf(board, stat, isMain))
    // Fifteen weeks of no interceptions is not worth a chart
    .filter(({ games }, i) => i === 0 || games.some((game) => game && game.value));

  function isFirst({ board, stat }: { board: BoardKey; stat: string }) {
    return board === first.board && stat === first.stat;
  }
}
