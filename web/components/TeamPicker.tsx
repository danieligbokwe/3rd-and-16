import { divisions } from "@/lib/data";
import { record } from "@/lib/words";
import styles from "./TeamPicker.module.css";
import { TeamTile } from "./TeamTile";

type Props = {
  /** Shows each team's record too. */
  detailed?: boolean;
  /** The heading level that comes next on the page. */
  heading?: "h2" | "h3";
};

/** All 32 teams in their colors, by division. */
export function TeamPicker({ detailed = false, heading: Heading = "h2" }: Props) {
  return (
    <div className={styles.divisions}>
      {divisions.map(({ name, teams }) => (
        <section key={name} aria-label={name}>
          <Heading>{name}</Heading>
          <ul className={styles.teams}>
            {teams.map((team) => (
              <li key={team.team}>
                <TeamTile team={team}>{detailed && record(team.record)}</TeamTile>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
