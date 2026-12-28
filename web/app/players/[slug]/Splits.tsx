import type { CSSProperties } from "react";
import { SPLIT_CARDS, SPLITS } from "@/lib/player-page-words";
import type { pageOf, PlayBoard, Split } from "@/lib/player-pages";
import { formatStat, wholeNumber } from "@/lib/player-stats";
import { mainBoard, type Player } from "@/lib/players";
import { count } from "@/lib/words";
import { PLAYS } from "./Fields";
import page from "./page.module.css";
import styles from "./Splits.module.css";
import { Switch } from "./Switch";
import { ENOUGH_PLAYS } from "./words";

type AllSplits = ReturnType<typeof pageOf>["splits"];

/** What counts as a play on each board, and the number that says how well they went. */
const MEASURED: Record<PlayBoard, { plays: string; caught?: string; points: string }> = {
  passing: { plays: "attempts", caught: "completions", points: "epa_per_play" },
  rushing: { plays: "carries", points: "epa_per_carry" },
  receiving: { plays: "targets", caught: "catches", points: "epa_per_target" },
};

/** Whether the average is about enough plays. A kneel-down is a carry, but never part of it. */
const isEnough = (row: Split, board: PlayBoard) =>
  (board === "rushing" ? row.runs! : row[MEASURED[board].plays]!) >= ENOUGH_PLAYS;

/** The boards worth splitting: the main job, and any other where some situation has enough plays. */
export function splitBoards(player: Player, splits: AllSplits): PlayBoard[] {
  const main = mainBoard(player);
  return (Object.keys(splits) as PlayBoard[])
    .filter((board) => board === main || splits[board]!.some((row) => isEnough(row, board)))
    .sort((a, b) => Number(b === main) - Number(a === main));
}

/** One board's season in four cards, each bar leaning right where it helped and left where it hurt. */
function SplitCards({ board, rows }: { board: PlayBoard; rows: Split[] }) {
  const { plays, caught, points } = MEASURED[board];
  const isSure = (row: Split) => isEnough(row, board) && row[points] !== null;
  const hasKneelDowns = board === "rushing" && rows.some((row) => row.runs! < row.carries!);
  const sure = rows.filter(isSure).sort((a, b) => b[points]! - a[points]!);
  const [best, worst] = [sure[0], sure[sure.length - 1]];
  const text = (row: Split) =>
    row[points] === null ? "–" : formatStat(board, points, row[points]);
  // Situations with few plays can be far out, and would squeeze every other bar
  const widest = Math.max(...sure.map((row) => Math.abs(row[points]!)), 0.01);

  return (
    <>
      {sure.length > 1 && (
        <p className={page.finding}>
          Best {SPLITS[best.key].when}, {text(best)}. Worst {SPLITS[worst.key].when}, {text(worst)}.
        </p>
      )}
      <p className={page.note}>
        Expected points per {PLAYS[board].one}
        {hasKneelDowns && ", kneel-downs left out"}. Right of the middle helped the offense, left of
        it hurt.
        {sure.length < rows.length && ` A dashed bar has fewer than ${ENOUGH_PLAYS} plays.`}
      </p>
      <div className={styles.cards}>
        {SPLIT_CARDS.map((card) => (
          <section key={card} className="card">
            <h3>{card}</h3>
            <ul>
              {rows
                .filter(({ key }) => SPLITS[key].card === card)
                .map((row) => {
                  const value = row[points] ?? 0;
                  const size = Math.min(1, Math.abs(value) / widest) * 50;
                  return (
                    <li key={row.key} data-sure={isSure(row)}>
                      <b>{SPLITS[row.key].label}</b>
                      <strong>{text(row)}</strong>
                      <span
                        className={styles.lean}
                        data-below={value < 0}
                        style={{ "--size": `${size}%` } as CSSProperties}
                        aria-hidden="true"
                      />
                      <span className={styles.line}>
                        {caught
                          ? `${row[caught]} of ${row[plays]}`
                          : count(row[plays]!, PLAYS[board].one)}
                        , {wholeNumber(row.yards!)} yards, {row.touchdowns} TD
                      </span>
                    </li>
                  );
                })}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

/** How a player did by place, down, score and time. */
export function Splits({ boards, splits }: { boards: PlayBoard[]; splits: AllSplits }) {
  const views = boards.map((board) => {
    const { shown } = PLAYS[board];
    return {
      key: board,
      label: shown[0].toUpperCase() + shown.slice(1),
      content: <SplitCards board={board} rows={splits[board]!} />,
    };
  });
  return <Switch name="situation" label="Show" views={views} />;
}
