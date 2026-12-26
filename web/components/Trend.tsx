import type { TeamColor } from "@/lib/colors";
import { AVERAGE, type Scale } from "@/lib/scale";
import styles from "./ranking.module.css";

type Props = {
  scores: number[];
  scale: Scale;
  colors: TeamColor[];
  width: number;
  height: number;
};

/**
 * Weekly scores against the yellow average line. The row's details list the values as text.
 * Needs at least two scores: one is a dot, not a trend.
 */
export function Trend({ scores, scale, colors, width, height }: Props) {
  const inset = 5;
  const latest = scores.length - 1;
  const x = (i: number) => inset + (i / latest) * (width - 2 * inset);
  const y = (score: number) => inset + (1 - scale.at(score) / 100) * (height - 2 * inset);

  return (
    <svg className={styles.spark} width={width} height={height} aria-hidden="true">
      <line className={styles.sparkAverage} x1="0" x2={width} y1={y(AVERAGE)} y2={y(AVERAGE)} />
      <polyline
        className={styles.sparkLine}
        points={scores.map((score, i) => `${x(i)},${y(score)}`).join(" ")}
      />
      <circle
        className={styles.sparkDot}
        fill={colors[0].hex}
        cx={x(latest)}
        cy={y(scores[latest])}
        r="4"
      />
    </svg>
  );
}
