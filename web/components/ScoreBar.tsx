import { striped, type TeamColor } from "@/lib/colors";
import { AVERAGE, type Scale } from "@/lib/scale";
import styles from "./ScoreBar.module.css";

type Props = { score: number; scale: Scale; colors: TeamColor[] };

/**
 * A score, then a bar in the team's colors running left or right of the yellow average line.
 * Right of the line is better than average, left is worse.
 */
export function ScoreBar({ score, scale, colors }: Props) {
  const line = scale.at(AVERAGE);
  const length = Math.abs(scale.at(score) - line);
  const isBelow = score < AVERAGE;
  return (
    <span className={styles.cell}>
      <span className={styles.number}>{score}</span>
      <span className={styles.track} aria-hidden="true">
        {scale.marks.map((mark) => (
          <span
            key={mark}
            className={styles.mark}
            data-average={mark === AVERAGE}
            style={{ left: `${scale.at(mark)}%` }}
          />
        ))}
        {score !== AVERAGE && (
          <span
            className={styles.bar}
            data-side={isBelow ? "left" : "right"}
            style={{
              ...(isBelow ? { right: `${100 - line}%` } : { left: `${line}%` }),
              width: `${length}%`,
              background: striped(colors),
            }}
          />
        )}
      </span>
    </span>
  );
}

/** The numbers along the top of a chart of score bars. */
export function ScaleLabels({ scale }: { scale: Scale }) {
  return (
    <span className={styles.labels} aria-hidden="true">
      {scale.marks.map((mark) => (
        <span key={mark} data-average={mark === AVERAGE} style={{ left: `${scale.at(mark)}%` }}>
          {mark}
        </span>
      ))}
    </span>
  );
}
