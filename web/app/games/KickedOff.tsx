import { TeamLink } from "@/components/TeamLink";
import type { ScheduledGame } from "@/lib/games";
import styles from "./page.module.css";
import { easternDate, groupBy, type Schedule } from "./schedule";
import { dayName, kickoffTime } from "./words";

/** Games that have started but have no score yet, kept small so the next one stays first. */
export function KickedOff({ games, schedule }: { games: ScheduledGame[]; schedule: Schedule }) {
  if (games.length === 0) return null;
  const { teams, now } = schedule;
  const today = easternDate(now);
  return (
    <section className={styles.day}>
      <h2>Already kicked off</h2>
      <p className={styles.note}>
        {games.length === 1 ? "Score" : "Scores"} to come with the next daily update.
      </p>
      {groupBy(games, ({ date, kickoff }) => kickoff ?? date).map((together) => (
        <div key={together[0].id} className={styles.slot}>
          <h3>
            {dayName(together[0].date, today)}
            {together[0].kickoff && `, ${kickoffTime(together[0].kickoff)}`}
          </h3>
          <ul className={styles.pairs}>
            {together.map(({ id, away, home, neutral }) => (
              <li key={id}>
                <TeamLink team={teams[away]} /> <span>{neutral ? "vs" : "at"}</span>{" "}
                <TeamLink team={teams[home]} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
