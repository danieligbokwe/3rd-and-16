import { sideBySide } from "@/lib/colors";
import { teamByCode, type RankedTeam, type UnitRanking } from "@/lib/data";
import { AVERAGE } from "@/lib/scale";
import styles from "./ScoreStrip.module.css";

/** Each column holds the teams within this many points of each other. */
const COLUMN_POINTS = 3;

/** 0 is the first column above average and -1 the first below, so 100 falls between columns. */
const columnOf = ({ score }: RankedTeam) => Math.floor((score - AVERAGE) / COLUMN_POINTS);

/** All 32 teams stacked up by score, in their colors, so a runaway leader stands alone. */
export function ScoreStrip({ ranking }: { ranking: UnitRanking }) {
  const { teams, noun } = ranking;
  const first = teams[0];
  const last = teams[teams.length - 1];
  const leftmost = Math.min(-1, columnOf(last));
  const columns = Array.from({ length: Math.max(0, columnOf(first)) - leftmost + 1 }, (_, i) =>
    teams.filter((team) => columnOf(team) === leftmost + i),
  );
  const label = ({ team, score }: RankedTeam) => `${teamByCode(team).nickname} ${score}`;

  return (
    <figure className={styles.figure}>
      <div className={styles.strip} aria-hidden="true">
        <span
          className={styles.average}
          style={{ left: `${(-leftmost / columns.length) * 100}%` }}
        >
          <span>Average 100</span>
        </span>
        {columns.map((stack, i) => (
          <span key={i} className={styles.stack}>
            {stack.map((row) => (
              <span
                key={row.team}
                className={styles.team}
                title={label(row)}
                style={{ background: sideBySide(teamByCode(row.team).colors) }}
              />
            ))}
          </span>
        ))}
      </div>
      <p className={styles.ends} aria-hidden="true">
        <span>{label(last)}</span>
        <span>{label(first)}</span>
      </p>
      <figcaption>
        Every {noun} in the league, worst to best, one block for each team. The{" "}
        {teamByCode(first.team).nickname} are at {first.score} and the{" "}
        {teamByCode(last.team).nickname} at {last.score}.
      </figcaption>
    </figure>
  );
}
