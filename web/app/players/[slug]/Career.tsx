import type { CSSProperties } from "react";
import { TeamCode } from "@/components/TeamCode";
import { teamLight } from "@/lib/colors";
import { season as thisSeason, teamByCode, throughWeek } from "@/lib/data";
import type { CareerLine, pageOf } from "@/lib/player-pages";
import { BOARDS, formatStat, PLAYER_STATS, type BoardKey } from "@/lib/player-stats";
import { gameStat } from "@/lib/player-words";
import type { Player } from "@/lib/players";
import { count } from "@/lib/words";
import { bigNumber, isNothing, numberIn } from "./numbers";
import page from "./page.module.css";
import { shownBoards } from "./parts";
import styles from "./Tables.module.css";
import { ENOUGH_PLAYS } from "./words";

const COLUMNS: Record<BoardKey, string[]> = {
  passing: [
    "yards",
    "completion_rate",
    "yards_per_attempt",
    "touchdowns",
    "interceptions",
    "sacks_taken",
  ],
  rushing: ["yards", "carries", "yards_per_carry", "touchdowns"],
  receiving: ["yards", "targets", "catches", "yards_per_catch", "touchdowns"],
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
/** Stats the source started to record later than the others. */
const SINCE: Record<string, number> = { targets: 2009, qb_hits: 2006, tackles_for_loss: 2012 };
/** How much a player has done on a board. It leaves out a receiver's three career throws. */
const VOLUME: Record<BoardKey, string> = {
  passing: "attempts",
  rushing: "carries",
  receiving: "catches",
  defense: "tackles",
};

const valueOf = (line: CareerLine, board: BoardKey, stat: string) => numberIn(line[board], stat);

type Props = { player: Player; career: ReturnType<typeof pageOf>["career"] };

/** Every season of a career, the latest first, with a bar for the player's main number. */
export function Career({ player, career: { seasons, total } }: Props) {
  // The bar shows what the week-by-week chart opens with, or yards
  const { board: mainBoard, stat: mainStat } = gameStat(player);
  const { name, label } = PLAYER_STATS[mainBoard][mainStat];
  const main = (line: CareerLine) => valueOf(line, mainBoard, mainStat);

  const now = shownBoards(player);
  const before = (Object.keys(COLUMNS) as BoardKey[]).filter(
    (board) => !now.includes(board) && (total[board]?.[VOLUME[board]] ?? 0) >= ENOUGH_PLAYS,
  );
  const boards = [...now, ...before].map((board) => ({
    board,
    stats: COLUMNS[board].filter((stat) => board !== mainBoard || stat !== mainStat),
  }));
  const columns = boards.flatMap(({ board, stats }) =>
    stats.map((stat, i) => ({ key: `${board} ${stat}`, board, stat, isFirst: i === 0 })),
  );

  const best = [...seasons].sort((a, b) => (main(b) ?? 0) - (main(a) ?? 0))[0];
  const most = main(best) ?? 0;

  const textOf = (line: CareerLine, board: BoardKey, stat: string) => {
    const value = valueOf(line, board, stat);
    return value === null ? "–" : formatStat(board, stat, value);
  };
  const cells = (line: CareerLine) =>
    columns.map(({ key, board, stat, isFirst }) => {
      const text = textOf(line, board, stat);
      return (
        <td key={key} data-first={isFirst} data-nothing={isNothing(text)}>
          {text}
        </td>
      );
    });
  const hasBlanks = seasons.some((line) =>
    columns.some(({ board, stat }) => textOf(line, board, stat) === "–"),
  );
  const late = columns.filter(({ board, stat }) =>
    seasons.some((line) => line[board]?.[stat] === null && line.season < SINCE[stat]),
  );

  return (
    <>
      {seasons.length > 1 && most > 0 && (
        <p className={page.finding}>
          Career high in {name}: {bigNumber(mainBoard, mainStat, most)},{" "}
          {best.season === thisSeason ? "this season" : `in ${best.season}`}.
        </p>
      )}
      <p className={page.note}>
        Regular seasons, with {thisSeason} through week {throughWeek}. The team is the last one of
        that season.
      </p>
      <div
        className={`card ${styles.scroll}`}
        tabIndex={0}
        role="region"
        aria-label="Season by season"
      >
        <table className={styles.table}>
          <thead>
            {boards.length > 1 && (
              <tr>
                <td colSpan={3} />
                {boards.map(({ board, stats }) => (
                  <th key={board} scope="colgroup" colSpan={stats.length}>
                    {BOARDS.find(({ key }) => key === board)!.label}
                  </th>
                ))}
              </tr>
            )}
            <tr>
              <th scope="col">Season</th>
              <th scope="col">Games</th>
              <th scope="col" className={styles.main}>
                {boards.length > 1 ? name[0].toUpperCase() + name.slice(1) : label}
              </th>
              {columns.map(({ key, board, stat, isFirst }) => (
                <th key={key} scope="col" data-first={isFirst}>
                  {PLAYER_STATS[board][stat].label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {seasons.map((line) => {
              const team = teamByCode(line.team);
              const value = main(line);
              return (
                <tr key={line.season}>
                  <th scope="row">
                    {line.season}
                    <TeamCode team={team} />
                  </th>
                  <td>{line.games}</td>
                  <td className={styles.main} style={teamLight(team.colors)}>
                    <span
                      className={styles.growth}
                      style={{ "--size": `${((value ?? 0) / (most || 1)) * 100}%` } as CSSProperties}
                    >
                      {textOf(line, mainBoard, mainStat)}
                    </span>
                  </td>
                  {cells(line)}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{count(total.seasons, "season")}</th>
              <td>{total.games}</td>
              <td className={styles.main}>{textOf(total, mainBoard, mainStat)}</td>
              {cells(total)}
            </tr>
          </tfoot>
        </table>
      </div>
      {hasBlanks && (
        <p className={page.note}>
          A dash means none that season.
          {late.map(
            ({ board, stat }) =>
              ` ${PLAYER_STATS[board][stat].label.replaceAll("\u00a0", " ")} were not recorded until ${SINCE[stat]}.`,
          )}
        </p>
      )}
    </>
  );
}
