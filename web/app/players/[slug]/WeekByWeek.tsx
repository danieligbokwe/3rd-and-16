"use client";

import { useState, type CSSProperties } from "react";
import { Choices } from "@/components/Choices";
import { useChoiceParam } from "@/components/useAddress";
import styles from "./WeekByWeek.module.css";

export type Week = {
  week: number;
  /** Why there was no game: "Bye". */
  gap?: string;
  game?: {
    /** "PIT", or "@PIT" away from home. */
    opponent: string;
    /** "at the Steelers, won 27–13". */
    title: string;
    /** "28 of 41, 3 touchdowns". */
    line: string;
  };
  /** The colors of an earlier team, for someone traded during the season. */
  light?: CSSProperties;
};

/** One number a visitor can look at. */
export type Choice = {
  key: string;
  label: string;
  average: { value: number; text: string } | null;
  /** The week with the best game, which is open at first. */
  best: number;
  /** One for each week, or false where there is nothing to show. */
  games: (false | { value: number; text: string; place: string })[];
};

type Props = {
  weeks: Week[];
  choices: Choice[];
  /** Which bars are from a team the player has left, in words and in that team's colors. */
  earlier: { words: string; light: CSSProperties }[];
};

/** One stat, game by game, against the player's own average. Every bar opens its game. */
export function WeekByWeek({ weeks, choices, earlier }: Props) {
  const [key, setKey] = useChoiceParam(
    "stat",
    choices.map((choice) => choice.key),
  );
  const [picked, setPicked] = useState<number | null>(null);
  const { games, average, best } = choices.find((choice) => choice.key === key)!;
  const open = picked ?? best;
  const { game } = weeks[open - 1];
  const number = games[open - 1];

  // The scale starts at zero, or lower for negative numbers, with room for a number past each end
  const values = [0, average?.value ?? 0, ...games.map((one) => (one ? one.value : 0))];
  const top = Math.max(...values) * 1.16;
  const bottom = Math.min(...values) * 1.3;
  const at = (value: number) => ((value - bottom) / (top - bottom || 1)) * 100;
  // "72.2%" is wider than a bar, and touches its neighbors where the screen is narrow
  const isLong = games.some((one) => one && one.text.length > 4);

  return (
    <div className="card">
      <Choices
        label="Show"
        name="stat"
        options={choices}
        chosen={key}
        onChoose={(chosen) => {
          setKey(chosen);
          setPicked(null);
        }}
      />
      <p className={styles.open}>
        <strong>{number ? number.text : "–"}</strong>
        <b>
          Week {open} {game?.title}
        </b>
        {/* The lines of all games lie on top of each other, so the tallest sets the height and the
            chart below stays where it is. Only the open one is seen and read */}
        <span className={styles.lines}>
          {weeks.map(
            ({ week, game: played }, i) =>
              played && (
                <span key={week} data-open={week === open}>
                  {played.line}. {games[i] && `${games[i].place}.`}
                </span>
              ),
          )}
        </span>
      </p>
      <div
        className={styles.chart}
        data-long={isLong}
        role="radiogroup"
        aria-label="Open a game"
      >
        {average && (
          <span
            className={styles.average}
            style={{ "--at": at(average.value) } as CSSProperties}
            aria-hidden="true"
          />
        )}
        {weeks.map(({ week, gap, game: played, light }, i) => {
          const one = games[i];
          const value = one ? one.value : 0;
          return played ? (
            <label key={week} className={styles.week} style={light}>
              <input
                type="radio"
                className="sr-only"
                name="game"
                checked={week === open}
                onChange={() => setPicked(week)}
                aria-label={`Week ${week} ${played.title}: ${one ? one.text : "nothing to show"}`}
              />
              <span className={styles.plot} aria-hidden="true">
                {one ? (
                  <>
                    <span
                      className={styles.bar}
                      data-below={value < 0}
                      style={
                        {
                          "--from": `${Math.min(at(0), at(value))}%`,
                          "--size": `${Math.abs(at(value) - at(0))}%`,
                        } as CSSProperties
                      }
                    />
                    <span
                      className={styles.value}
                      style={{ bottom: `${Math.max(at(value), at(0))}%` }}
                    >
                      {one.text}
                    </span>
                  </>
                ) : (
                  <span className={styles.gap}>No plays</span>
                )}
              </span>
              <span className={styles.axis} aria-hidden="true">
                <strong>{week}</strong>
                <span>{played.opponent}</span>
              </span>
            </label>
          ) : (
            <span key={week} className={styles.week}>
              <span className={styles.plot}>
                <span className={styles.gap}>
                  <span className="sr-only">Week {week}: </span>
                  {gap}
                </span>
              </span>
              <span className={styles.axis} aria-hidden="true">
                <strong>{week}</strong>
              </span>
            </span>
          );
        })}
      </div>
      <div className={styles.key}>
        {average && <p className={styles.yellow}>Season average: {average.text}</p>}
        {earlier.map(({ words, light }) => (
          <p key={words} className={styles.earlier} style={light}>
            {words}
          </p>
        ))}
      </div>
    </div>
  );
}
