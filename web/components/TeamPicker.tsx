import { divisions } from "@/lib/data";
import { ordinal, record } from "@/lib/words";
import styles from "./TeamPicker.module.css";
import { TeamTile } from "./TeamTile";

type Props = {
  /** Shows each team's place and record too. */
  detailed?: boolean;
  /** The heading level that comes next on the page. */
  heading?: "h2" | "h3";
};

/** All 32 teams in their colors, by division, in standings order. */
export function TeamPicker({ detailed = false, heading: Heading = "h2" }: Props) {
  return (
    <div className={styles.divisions}>
      {divisions.map(({ name, teams }) => (
        <section key={name} aria-label={name}>
          <Heading>{name}</Heading>
          <ul className={styles.teams}>
            {teams.map((team) => (
              <li key={team.team}>
                <TeamTile team={team}>
                  {detailed && `${ordinal(team.division_rank)}, ${record(team.record)}`}
                </TeamTile>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
