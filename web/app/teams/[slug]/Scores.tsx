import { PageLink } from "@/components/PageLink";
import { ScaleLabels, ScoreBar } from "@/components/ScoreBar";
import { season, teamScores, throughWeek, type Team } from "@/lib/data";
import { scoreScale } from "@/lib/scale";
import {
  definitionId,
  MEASURES,
  UNITS,
  unitPath,
  type ScoreKey,
  type UnitKey,
} from "@/lib/units";
import { ordinal } from "@/lib/words";
import styles from "./page.module.css";

/** Scores in the order a team lines up, with the ranking each one links to. */
export const SCORE_ROWS: { key: ScoreKey; page: UnitKey; isPart?: boolean }[] = [
  { key: "offensive_line", page: "offensive_line" },
  { key: "pass_block", page: "offensive_line", isPart: true },
  { key: "run_block", page: "offensive_line", isPart: true },
  { key: "defense", page: "defense" },
  { key: "defensive_front", page: "defensive_front" },
  { key: "pass_rush", page: "pass_rush", isPart: true },
  { key: "run_front", page: "defensive_front", isPart: true },
  { key: "secondary", page: "secondary" },
];

export const unitWords = (key: ScoreKey) => UNITS.find((unit) => unit.key === key);
export const scoreLabel = (key: ScoreKey) => unitWords(key)?.label ?? MEASURES[key].label;

const scale = scoreScale(teamScores);

/** Every unit score as a bar in the team's colors, each linked to its ranking. */
export function Scores({ team }: { team: Team }) {
  return (
    <table className={styles.scores} data-intro="true">
      <caption>
        {season} regular season, through week {throughWeek}. No minimum plays. Right of the yellow
        line is better than average, left is worse. This is how they have played, not a forecast.{" "}
        <a href={`#${definitionId("score")}`}>How the scores work</a>
      </caption>
      <thead>
        <tr>
          <th scope="col">Unit</th>
          <th scope="col">
            Score
            <ScaleLabels scale={scale} />
          </th>
          <th scope="col">Rank</th>
        </tr>
      </thead>
      <tbody>
        {SCORE_ROWS.map(({ key, page, isPart }) => {
          const { score, rank } = team.scores[key];
          const { slug } = UNITS.find((unit) => unit.key === page)!;
          return (
            <tr key={key} data-part={isPart}>
              <th scope="row">
                <PageLink href={`${unitPath(slug)}?team=${team.team}`}>{scoreLabel(key)}</PageLink>
              </th>
              <td>
                <ScoreBar score={score} scale={scale} colors={team.colors} />
              </td>
              <td>{ordinal(rank)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
