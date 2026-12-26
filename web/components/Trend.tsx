import { AVERAGE, tone, type Scale } from "@/lib/scale";
import styles from "./ranking.module.css";

type Props = { scores: number[]; scale: Scale; width: number; height: number };

/** Weekly scores against the yellow average line. The row's details list the values as text. */
export function Trend({ scores, scale, width, height }: Props) {
  const inset = 4;
  const latest = scores.length - 1;
  const x = (i: number) => inset + (latest > 0 ? i / latest : 1) * (width - 2 * inset);
  const y = (score: number) => inset + (1 - scale.at(score) / 100) * (height - 2 * inset);

  return (
    <svg className={styles.spark} width={width} height={height} aria-hidden="true">
      <line className={styles.sparkAverage} x1="0" x2={width} y1={y(AVERAGE)} y2={y(AVERAGE)} />
      <polyline
        className={styles.sparkLine}
        points={scores.map((score, i) => `${x(i)},${y(score)}`).join(" ")}
      />
      <circle data-tone={tone(scores[latest])} cx={x(latest)} cy={y(scores[latest])} r="3.5" />
    </svg>
  );
}
