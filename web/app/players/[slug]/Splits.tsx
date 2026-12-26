import type { CSSProperties } from "react";
import { striped, type TeamColor } from "@/lib/colors";
import { season, throughWeek } from "@/lib/data";
import { SPLITS } from "@/lib/player-page-words";
import type { pageOf, PlayBoard, Split } from "@/lib/player-pages";
import { BOARDS, formatStat, PLAYER_STATS, wholeNumber } from "@/lib/player-stats";
import { mainBoard, type Player } from "@/lib/players";
import { PLAY } from "./Fields";
import styles from "./Splits.module.css";
import { ENOUGH_PLAYS } from "./words";

type AllSplits = ReturnType<typeof pageOf>["splits"];

/** What counts as a play on each board, and the number that says how well they went. */
export const MEASURED: Record<PlayBoard, { plays: string; points: string }> = {
  passing: { plays: "attempts", points: "epa_per_play" },
  rushing: { plays: "carries", points: "epa_per_carry" },
  receiving: { plays: "targets", points: "epa_per_target" },
};

/** The splits worth a table: the main job, and any other where some situation has enough plays. */
export function splitBoards(player: Player, splits: AllSplits): PlayBoard[] {
  const main = mainBoard(player);
  return (Object.keys(splits) as PlayBoard[])
    .filter((board) => {
      const { plays } = MEASURED[board];
      return board === main || splits[board]!.some((row) => row[plays]! >= ENOUGH_PLAYS);
    })
    .sort((a, b) => Number(b === main) - Number(a === main));
}

type Props = {
  board: PlayBoard;
  rows: Split[];
  /** The player's expected points per play over the whole season. */
  average: number | null;
  colors: TeamColor[];
  isOnlyBoard: boolean;
};

/** One board's season cut up by situation, with a bar for how well each part went. */
export function Splits({ board, rows, average, colors, isOnlyBoard }: Props) {
  const { plays, points } = MEASURED[board];
  const isSure = (row: Split) => row[plays]! >= ENOUGH_PLAYS && row[points] !== null;
  const sure = rows.filter(isSure).sort((a, b) => b[points]! - a[points]!);
  const text = (row: Split) => formatStat(board, points, row[points]);

  // Situations with few plays can be far out, and would squeeze every other bar
  const values = [0, average ?? 0, ...sure.map((row) => row[points]!)];
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const margin = (high - low || 1) * 0.04;
  const at = (value: number) => {
    const share = (value - low + margin) / (high - low + 2 * margin);
    return Math.min(1, Math.max(0, share)) * 100;
  };

  const [best, worst] = [sure[0], sure[sure.length - 1]];
  return (
    <div>
      {!isOnlyBoard && <h3>{BOARDS.find(({ key }) => key === board)!.label}</h3>}
      {sure.length > 1 && (
        <p className={styles.finding}>
          Best {SPLITS[best.key].when}, {text(best)} a {PLAY[board]}. Worst{" "}
          {SPLITS[worst.key].when}, {text(worst)}.
        </p>
      )}
      <table
        className={styles.table}
        style={{ "--zero": at(0), "--average": at(average ?? 0) } as CSSProperties}
        data-average={average !== null}
      >
        <caption>
          {season}, through week {throughWeek}.
          {average !== null &&
            ` The yellow line is the season average, ${formatStat(board, points, average)}.`}
          {sure.length < rows.length && ` Dashed bars rest on fewer than ${ENOUGH_PLAYS} plays.`} The
          2nd half includes overtime, and the red zone is the other team’s 20 yards.
        </caption>
        <thead>
          <tr>
            <th scope="col">Situation</th>
            <th scope="col">{PLAYER_STATS[board][plays].label}</th>
            <th scope="col">Yards</th>
            <th scope="col">
              <abbr title="Touchdowns">TD</abbr>
            </th>
            {board === "passing" && (
              <th scope="col" data-wide>
                <abbr title="Interceptions">INT</abbr>
              </th>
            )}
            <th scope="col">{PLAYER_STATS[board][points].label}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const value = row[points];
            const { part, label } = SPLITS[row.key];
            return (
              <tr key={row.key} data-start={i > 0 && part !== SPLITS[rows[i - 1].key].part}>
                <th scope="row">{label}</th>
                <td>{wholeNumber(row[plays]!)}</td>
                <td>{wholeNumber(row.yards!)}</td>
                <td>{row.touchdowns}</td>
                {board === "passing" && <td data-wide>{row.interceptions}</td>}
                <td>
                  <span className={styles.points} data-sure={isSure(row)}>
                    {value === null ? "–" : text(row)}
                  </span>
                  <span className={styles.track} aria-hidden="true">
                    {value !== null && value !== 0 && (
                      <span
                        data-sure={isSure(row)}
                        style={
                          {
                            "--low": at(Math.min(0, value)),
                            "--high": at(Math.max(0, value)),
                            background: isSure(row) ? striped(colors) : undefined,
                          } as CSSProperties
                        }
                      />
                    )}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
