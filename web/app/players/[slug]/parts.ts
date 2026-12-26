import { type BoardKey } from "@/lib/player-stats";
import { amount } from "@/lib/player-words";
import { mainBoard, type Player } from "@/lib/players";
import { ENOUGH_PLAYS } from "./words";

export const PLAYS: Partial<Record<BoardKey, string>> = {
  passing: "attempts",
  rushing: "carries",
  receiving: "targets",
};

const total = (player: Player, board: BoardKey, stat: string) =>
  player.boards[board]!.stats[stat].value ?? 0;

/** The boards that get numbers of their own, the main one first. A receiver's two runs do not. */
export function shownBoards(player: Player): BoardKey[] {
  const main = mainBoard(player);
  const others = (Object.keys(player.boards) as BoardKey[]).filter((board) => board !== main);
  return [
    main,
    ...others.filter((board) => {
      const plays = PLAYS[board];
      return !plays || total(player, board, plays) >= ENOUGH_PLAYS;
    }),
  ];
}

/** "2 carries for 15 yards and 1 touchdown", for each board that is left out. */
export function sideJobs(player: Player): string[] {
  const shown = shownBoards(player);
  return (Object.keys(player.boards) as BoardKey[])
    .filter((board) => !shown.includes(board))
    .map((board) => {
      const of = (stat: string, many: string) => amount(total(player, board, stat), many);
      const plays =
        board === "passing"
          ? `${total(player, board, "completions")} of ${of("attempts", "throws")} completed`
          : board === "receiving"
            ? `${of("catches", "catches")} on ${of("targets", "targets")}`
            : of("carries", "carries");
      const touchdowns = total(player, board, "touchdowns");
      return `${plays} for ${of("yards", "yards")}${touchdowns ? ` and ${of("touchdowns", "touchdowns")}` : ""}`;
    });
}
