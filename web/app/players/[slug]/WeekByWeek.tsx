"use client";

import type { CSSProperties } from "react";
import { useStatParam } from "@/components/useAddress";
import { striped, type TeamColor } from "@/lib/colors";
import { formatStat, PLAYER_STATS, type BoardKey } from "@/lib/player-stats";
import styles from "./WeekByWeek.module.css";

export type Week = {
  week: number;
  /** "at PIT", or why there is no game: "Bye". */
  label: string;
  /** "at the Steelers". Only when the player had a game. */
  where?: string;
  /** Only when it was not the team they play for now. */
  team?: string;
};

/** One number a visitor can look at, with a value for each week. */
export type Choice = {
  key: string;
  board: BoardKey;
  stat: string;
  label: string;
  /** Null where the player had no game, or nothing to take an average of. */
  values: (number | null)[];
  average: number | null;
  /** How many plays each week's average rests on. */
  plays?: number[];
};

type Props = {
  weeks: Week[];
  choices: Choice[];
  colors: TeamColor[];
  /** The colors of a team the player was on earlier in the season. */
  earlier: Record<string, TeamColor[]>;
};

/** Two games can share a season high, and more than that says nothing about any of them. */
const MOST_MARKS = 2;

/** One mark for each game against the player's own average, with a choice of what to look at. */
export function WeekByWeek({ weeks, choices, colors, earlier }: Props) {
  const [key, setKey] = useStatParam(choices.map((choice) => choice.key));
  const { board, stat, values, average, plays } = choices.find((choice) => choice.key === key)!;

  const numbers = values.filter((value) => value !== null);
  const [least, most] = [Math.min(...numbers), Math.max(...numbers)];
  const { fewestIsBest, isWorkload, format } = PLAYER_STATS[board][stat];
  const [best, worst] = fewestIsBest ? [least, most] : [most, least];
  const [bestWord, worstWord] = isWorkload ? ["Most", "Fewest"] : ["Best", "Worst"];
  const holders = (value: number) => weeks.filter((_, i) => values[i] === value);
  const isMarked = (value: number) => best !== worst && holders(value).length <= MOST_MARKS;

  // The scale starts at zero, or lower for negative numbers, with room for the words past each end
  const [low, high] = [Math.min(0, least, average ?? 0), Math.max(0, most, average ?? 0)];
  const room = (high - low || 1) * 0.26;
  const bottom = low < 0 ? low - room : 0;
  const at = (value: number) => ((value - bottom) / (high + room - bottom)) * 100;

  /** "13.5" or "2" sacks, not "2.0". */
  const textOf = (value: number) =>
    format === "half" ? String(value) : formatStat(board, stat, value);

  /** "+0.71 at the Steelers in week 9, on 34 throws". */
  function story(value: number): string {
    const games = holders(value);
    const text = textOf(value);
    if (games.length > MOST_MARKS) return `${text}, in ${games.length} games`;
    const where = games.map(({ week, where }) => `${where} in week ${week}`).join(" and ");
    const rest = plays && games.length === 1 ? plays[games[0].week - 1] : 0;
    const unit = { passing: "throw", rushing: "carry", receiving: "target", defense: "" }[board];
    const units = rest === 1 ? unit : unit === "carry" ? "carries" : `${unit}s`;
    return `${text} ${where}${rest ? `, on ${rest} ${units}` : ""}`;
  }

  return (
    <div>
      <fieldset className={styles.choices}>
        <legend className="sr-only">Show</legend>
        {choices.map((choice) => (
          <label key={choice.key}>
            <input
              type="radio"
              name="stat"
              checked={choice.key === key}
              onChange={() => setKey(choice.key)}
            />
            {choice.label}
          </label>
        ))}
      </fieldset>

      <div className={styles.story} aria-live="polite">
        {average !== null && (
          <p className={styles.average}>
            Season average{" "}
            {format === "points"
              ? formatStat(board, stat, average)
              : `${average.toFixed(1)} a game`}
          </p>
        )}
        {best === worst ? (
          <p>{story(best)}.</p>
        ) : (
          <p>
            <strong>{bestWord}:</strong> {story(best)}. <strong>{worstWord}:</strong> {story(worst)}.
          </p>
        )}
      </div>

      <ol
        className={styles.chart}
        style={
          {
            "--across": striped(colors),
            "--up": striped(colors, "to right"),
            "--zero": at(0),
            "--average": at(average ?? 0),
          } as CSSProperties
        }
        data-average={average !== null}
      >
        {weeks.map(({ week, label, where, team }, i) => {
          const value = values[i];
          const then = team && earlier[team];
          const mark =
            value !== null && isMarked(value)
              ? value === best
                ? bestWord
                : value === worst
                  ? worstWord
                  : null
              : null;
          return (
            <li
              key={week}
              data-gap={!where}
              data-below={value !== null && value < 0}
              style={
                {
                  "--low": at(Math.min(0, value ?? 0)),
                  "--high": at(Math.max(0, value ?? 0)),
                  ...(then && { "--across": striped(then), "--up": striped(then, "to right") }),
                } as CSSProperties
              }
            >
              <span className={styles.week}>
                <span className="sr-only">Week </span>
                {week}
              </span>
              <span className={styles.game}>{label}</span>
              {where && (
                <span className={styles.value}>
                  {value === null ? "None" : textOf(value)}
                  {mark && <span>{mark}</span>}
                </span>
              )}
              <span className={styles.plot} aria-hidden="true">
                {value !== null && value !== 0 && <span className={styles.bar} />}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
