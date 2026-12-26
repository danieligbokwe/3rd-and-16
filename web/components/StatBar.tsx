import { striped, type TeamColor } from "@/lib/colors";
import styles from "./StatBar.module.css";

/** A scale from zero, with a mark at each round number on the way. */
export type StatScale = { max: number; marks: number[] };

/** Wide enough for the largest value given, with a mark or two, three at most. */
export function statScale(values: number[]): StatScale {
  const largest = Math.max(1, ...values);
  const size = 10 ** Math.floor(Math.log10(largest));
  const step = [0.5, 1, 2, 5]
    .map((part) => Math.max(1, part * size))
    .find((one) => largest / one < 3.5)!;
  const marks = Array.from({ length: Math.floor(largest / step) }, (_, i) => (i + 1) * step);
  // A little room keeps the longest bar off the edge
  return { max: largest * 1.02, marks };
}

type Props = {
  /** The value as text. */
  children: string;
  value: number;
  scale: StatScale;
  colors: TeamColor[];
};

/** A number, then a bar in the team's colors that starts at zero. */
export function StatBar({ children, value, scale, colors }: Props) {
  return (
    <span className={styles.cell}>
      <span className={styles.number}>{children}</span>
      <span className={styles.track} aria-hidden="true">
        {scale.marks.map((mark) => (
          <span
            key={mark}
            className={styles.mark}
            style={{ left: `${(mark / scale.max) * 100}%` }}
          />
        ))}
        {value > 0 && (
          <span
            className={styles.bar}
            style={{ width: `${(value / scale.max) * 100}%`, background: striped(colors) }}
          />
        )}
      </span>
    </span>
  );
}

/** The numbers along the top of a chart of bars. */
export function StatScaleLabels({ scale }: { scale: StatScale }) {
  return (
    <span className={styles.labels} aria-hidden="true">
      {scale.marks.map((mark) => (
        <span key={mark} style={{ left: `${(mark / scale.max) * 100}%` }}>
          {mark.toLocaleString("en-US")}
        </span>
      ))}
    </span>
  );
}
