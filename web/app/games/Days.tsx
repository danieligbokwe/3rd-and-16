import { FaceOff } from "@/components/FaceOff";
import type { ScheduledGame } from "@/lib/games";
import { Mismatch } from "./Mismatch";
import styles from "./Days.module.css";
import { easternDate, groupBy, sidesOf, statusOf, type Schedule } from "./schedule";
import { dayName, endingWords, favoriteWords, kickoffTime, weekName } from "./words";

type DaysProps = {
  games: ScheduledGame[];
  schedule: Schedule;
  /** The week named above this list. A day in any other week gets a label. */
  week?: number;
};

/** Games in the order given, under a heading for each day and each kickoff time. */
export function Days({ games, schedule, week }: DaysProps) {
  const today = easternDate(schedule.now);
  return groupBy(games, ({ date }) => date).map((day, i, days) => (
    <section key={day[0].date} className={styles.day}>
      <h2>
        {dayName(day[0].date, today)}
        {day[0].week !== (days[i - 1]?.[0].week ?? week) && <span> {weekName(day[0])}</span>}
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
  const status = statusOf(game, schedule.now);
  const news = {
    upcoming: favoriteWords(game, schedule.teams),
    "kicked off": "Kicked off. Score to come",
    final: endingWords(game),
  }[status];
  return (
    <li className={styles.game}>
      <div>
        <FaceOff {...sidesOf(game, schedule)} size={size} />
        {status === "upcoming" && (
          <Mismatch game={game} teams={schedule.teams} label="against" />
        )}
      </div>
      <p className={styles.about}>
        {news && <strong>{news}</strong>} <span>{game.stadium}</span>
      </p>
    </li>
  );
}
