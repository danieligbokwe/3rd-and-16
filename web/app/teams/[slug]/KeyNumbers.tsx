import { PageLink } from "@/components/PageLink";
import { Rank } from "@/components/Rank";
import { Trend } from "@/components/Trend";
import { rankings, teamScores, type Team, type TeamStat } from "@/lib/data";
import { scoreScale } from "@/lib/scale";
import { TEAM_STATS } from "@/lib/team-stats";
import { unitPath, type UnitKey } from "@/lib/units";
import styles from "./KeyNumbers.module.css";

const scale = scoreScale(teamScores);

/** The four numbers that sum a team up: points for and against, then our two main scores. */
export function KeyNumbers({ team }: { team: Team }) {
  return (
    <ul className={styles.cards}>
      <Points team={team} group="offense" label="Points scored per game" />
      <Points team={team} group="defense" label="Points allowed per game" />
      <Score team={team} unit="offensive_line" />
      <Score team={team} unit="defense" />
    </ul>
  );
}

type PointsProps = { team: Team; group: TeamStat["group"]; label: string };

/** An average, with a small bar for each game. The team's best game is in its color. */
function Points({ team, group, label }: PointsProps) {
  const stat = team.stats.find((one) => one.key === "points_per_game" && one.group === group)!;
  const points = team.games.map((game) =>
    group === "offense" ? game.points : game.opponent_points,
  );
  const best = group === "offense" ? Math.max(...points) : Math.min(...points);
  const most = Math.max(...points, 1);
  return (
    <li className="glass">
      <span className={styles.top}>
        {label}
        {stat.rank !== null && <Rank rank={stat.rank} colors={team.colors} />}
      </span>
      <strong>
        {stat.value === null ? "Not available" : TEAM_STATS.points_per_game.format(stat.value)}
      </strong>
      <span className={styles.note}>Game by game, the best in color</span>
      <span className={styles.games} aria-hidden="true">
        {points.map((value, i) => (
          <span key={i} data-best={value === best} style={{ height: `${(value / most) * 100}%` }} />
        ))}
      </span>
    </li>
  );
}

/** One of our scores, with its path from week to week against the yellow average line. */
function Score({ team, unit }: { team: Team; unit: UnitKey }) {
  const { score, rank } = team.scores[unit];
  const { label, slug, teams } = rankings.find((one) => one.key === unit)!;
  const { trend } = teams.find((one) => one.team === team.team)!;
  return (
    <li className="glass">
      <span className={styles.top}>
        <PageLink href={`${unitPath(slug)}?team=${team.team}`}>{label} score</PageLink>
        <Rank rank={rank} colors={team.colors} />
      </span>
      <strong>{score}</strong>
      <span className={styles.note}>100 is average</span>
      {trend.length > 1 && (
        <span className={styles.trend}>
          <Trend scores={trend} scale={scale} colors={team.colors} width={220} height={34} />
        </span>
      )}
    </li>
  );
}
