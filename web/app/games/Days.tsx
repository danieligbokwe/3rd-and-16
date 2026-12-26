import { FaceOff } from "@/components/FaceOff";
import { PageLink } from "@/components/PageLink";
import type { ScheduledGame } from "@/lib/games";
import styles from "./page.module.css";
import { easternDate, groupBy, sidesOf, statusOf, type Schedule } from "./schedule";
import { dayName, endingWords, favoriteWords, kickoffTime, unitWords, weekName } from "./words";

/** Games in the order given, under a heading for each day and each kickoff time. */
export function Days({ games, schedule }: { games: ScheduledGame[]; schedule: Schedule }) {
  const today = easternDate(schedule.now);
  return groupBy(games, ({ date }) => date).map((day) => (
    <section key={day[0].date} className={styles.day}>
      <h2>
        {dayName(day[0].date, today)} <span>{weekName(day[0])}</span>
      </h2>
      {groupBy(day, ({ kickoff }) => kickoff).map((together) => (
        <div key={together[0].id} className={styles.slot}>
          <h3>{kickoffTime(together[0].kickoff)}</h3>
          <ul>
            {together.map((game) => (
              <GameRow key={game.id} game={game} schedule={schedule} size="small" />
            ))}
          </ul>
        </div>
      ))}
    </section>
  ));
}

type RowProps = { game: ScheduledGame; schedule: Schedule; size: "small" | "medium" };

/** Both teams in their colors, then what there is to know about the game. */
export function GameRow({ game, schedule, size }: RowProps) {
  const { stadium, mismatch } = game;
  const status = statusOf(game, schedule.now);
  return (
    <li className={styles.game}>
      <FaceOff {...sidesOf(game, schedule)} size={size} />
      <div className={styles.about}>
        <p>
          {status === "final" && <strong>{endingWords(game)}</strong>}
          {status === "kicked off" && <strong>Kicked off. Score to come</strong>}
          {status === "upcoming" && <strong>{favoriteWords(game, schedule.teams)}</strong>}{" "}
          {stadium}
        </p>
        {status === "upcoming" && mismatch && (
          <Mismatch {...mismatch} teams={schedule.teams} />
        )}
      </div>
    </li>
  );
}

type MismatchProps = NonNullable<ScheduledGame["mismatch"]> & Pick<Schedule, "teams">;

/** How far apart two facing units have been so far. Never word it as a prediction (D-008). */
function Mismatch({ strong, weak, teams }: MismatchProps) {
  const [better, worse] = [strong, weak].map((side) => unitWords(side, teams));
  return (
    <PageLink href={better.href}>
      {better.name}, {better.rank}, against the {worse.name}, {worse.rank}
    </PageLink>
  );
}
