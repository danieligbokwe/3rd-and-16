import { FaceOff } from "@/components/FaceOff";
import { PageLink } from "@/components/PageLink";
import type { ScheduledGame } from "@/lib/games";
import { GameRow } from "./Days";
import styles from "./page.module.css";
import { easternDate, sidesOf, type Schedule } from "./schedule";
import { dayName, favoriteWords, kickoffTime, timeLeft, unitWords, weekName } from "./words";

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
      <header className={`wrap ${styles.kickoffHead}`}>
        <div>
          <p className="when">
            {schedule.season} · {weekName(game)}
          </p>
          <h1>
            <span>{title} </span>
            {day}
            {game.kickoff && `, ${kickoffTime(game.kickoff)}`}
          </h1>
        </div>
        <Countdown kickoff={game.kickoff} schedule={schedule} />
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
function Countdown({ kickoff, schedule }: { kickoff: string | null; schedule: Schedule }) {
  if (!kickoff) return <p className={styles.countdown}>Kickoff time not set yet</p>;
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

/** What to know about one game: the betting line, the mismatch and the stadium. */
function Facts({ game, schedule }: { game: ScheduledGame; schedule: Schedule }) {
  const { mismatch, stadium } = game;
  const sides = mismatch && [mismatch.strong, mismatch.weak].map((s) => unitWords(s, schedule.teams));
  return (
    <dl className={`wrap ${styles.facts}`}>
      <div>
        <dt>Betting line</dt>
        <dd>{favoriteWords(game, schedule.teams) ?? "Not set yet"}</dd>
      </div>
      {sides && (
        <div>
          <dt>Biggest mismatch</dt>
          <dd>
            <PageLink href={sides[0].href}>
              {sides[0].name}, {sides[0].rank}
            </PageLink>
            , against the{" "}
            <PageLink href={sides[1].href}>
              {sides[1].name}, {sides[1].rank}
            </PageLink>
          </dd>
        </div>
      )}
      {stadium && (
        <div>
          <dt>Stadium</dt>
          <dd>{stadium}</dd>
        </div>
      )}
    </dl>
  );
}
