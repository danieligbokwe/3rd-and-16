import { teamBlock } from "@/lib/colors";
import { season, throughWeek, type Team, type TeamStat } from "@/lib/data";
import { TEAM_STATS } from "@/lib/team-stats";
import { definitionId } from "@/lib/units";
import { ordinal } from "@/lib/words";
import styles from "./page.module.css";

/** Ranks this good are marked in the team's color. */
const STRONG_RANK = 5;

/** What the team did on offense and allowed on defense, with its league rank for each. */
export function Stats({ team }: { team: Team }) {
  const find = (key: string, group: TeamStat["group"]) =>
    team.stats.find((stat) => stat.key === key && stat.group === group);

  function cell(key: string, group: TeamStat["group"]) {
    const stat = find(key, group);
    if (!stat || stat.value === null || stat.rank === null) return "Not available";
    const isStrong = stat.rank <= STRONG_RANK;
    return (
      <>
        {TEAM_STATS[key].format(stat.value)}{" "}
        <span
          className={styles.rank}
          data-strong={isStrong}
          style={isStrong ? teamBlock(team.colors) : undefined}
        >
          {ordinal(stat.rank)}
        </span>
      </>
    );
  }

  return (
    <table className={styles.stats}>
      <caption>
        {season} regular season, through week {throughWeek}. No minimum plays. Offense is what they
        did, defense is what they allowed. 1st is always best, and the top {STRONG_RANK} wear team
        colors. Ranks use more decimals than you see here, and tied teams share a rank.
      </caption>
      <thead>
        <tr>
          <th scope="col">Stat</th>
          <th scope="col">Offense</th>
          <th scope="col">Defense</th>
        </tr>
      </thead>
      <tbody>
        {Object.entries(TEAM_STATS).map(([key, { label }]) => (
          <tr key={key}>
            <th scope="row">
              <a href={`#${definitionId(key)}`}>{label}</a>
            </th>
            <td>{cell(key, "offense")}</td>
            <td>{cell(key, "defense")}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
