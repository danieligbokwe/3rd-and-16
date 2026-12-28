import { FaceOff } from "@/components/FaceOff";
import type { ScheduledGame } from "@/lib/games";
import { GameRow } from "./Days";
import { Mismatch } from "./Mismatch";
import styles from "./Kickoff.module.css";
import { easternDate, sidesOf, type Schedule } from "./schedule";
import { dayName, favoriteWords, kickoffTime, timeLeft, weekName } from "./words";

type Props = {
  /** One game, or all of those that kick off at the same moment. */
  games: ScheduledGame[];
  schedule: Schedule;
  /** The words above the day and time. */
  title: string;
};

/** A kickoff that has not come yet, big: when it is, how long is left, and who plays. */
export function Kickoff({ games, schedule, title }: Props) {
  const [game] = games;
  const day = dayName(game.date, easternDate(schedule.now));
  return (
    <section>
      <header className={`wrap ${styles.head}`}>
        <div>
          <p className="when">
            {schedule.season} · {weekName(game)}
          </p>
          <h1>
            <small>{title} </small>
            <span>
              {day}
              {game.kickoff && ","}
            </span>{" "}
            {game.kickoff && <span>{kickoffTime(game.kickoff)}</span>}
          </h1>
        </div>
        <Countdown games={games} schedule={schedule} />
      </header>
      {games.length === 1 ? (
        <>
          <FaceOff {...sidesOf(game, schedule)} size="big" />
          <Facts game={game} schedule={schedule} />
        </>
      ) : (
        <ul className={`wrap ${styles.together}`}>
          {games.map((one) => (
            <GameRow key={one.id} game={one} schedule={schedule} size="medium" />
          ))}
        </ul>
      )}
    </section>
  );
}

/** Only a live page knows how much time is left. The space is held for it so nothing moves. */
function Countdown({ games, schedule }: { games: ScheduledGame[]; schedule: Schedule }) {
  const [{ kickoff }] = games;
  if (!kickoff) {
    return (
      <p className={styles.countdown}>
        Kickoff {games.length === 1 ? "time" : "times"} not set yet
      </p>
    );
  }
  return (
    <p className={styles.countdown} role="timer">
      {schedule.isLive && (
        <>
          {timeLeft(Date.parse(kickoff) - schedule.now).map(({ amount, unit }) => (
            <span key={unit}>
              <strong>{amount}</strong> {unit}{" "}
            </span>
          ))}
          to go
        </>
      )}
    </p>
  );
}

/** The mismatch, the betting line and the stadium. */
function Facts({ game, schedule }: { game: ScheduledGame; schedule: Schedule }) {
  return (
    <div className="wrap">
      <div className={`glass ${styles.facts}`}>
        <Mismatch game={game} teams={schedule.teams} label="Biggest mismatch" />
        <dl>
          <div>
            <dt>Betting line</dt>
            <dd>{favoriteWords(game, schedule.teams) ?? "Not set yet"}</dd>
          </div>
          {game.stadium && (
            <div>
              <dt>Stadium</dt>
              <dd>{game.stadium}</dd>
            </div>
          )}
        </dl>
      </div>
    </div>
  );
}
