import { FaceOff } from "@/components/FaceOff";
import type { ScheduledGame } from "@/lib/games";
import { longDate } from "@/lib/words";
import days from "./Days.module.css";
import kickoff from "./Kickoff.module.css";
import { LatestResults } from "./LatestResults";
import { sidesOf, statusOf, type Schedule } from "./schedule";
import { endingWords } from "./words";

type Props = { game: ScheduledGame; schedule: Schedule };

/** The last game of the season stays on top from its kickoff until the next season's schedule. */
export function SuperBowl({ game, schedule }: Props) {
  const { away, home, away_points, home_points, stadium, date } = game;
  const isFinal = statusOf(game, schedule.now) === "final";
  const winner = away_points! > home_points! ? away : home;
  const others = schedule.games.filter((one) => one !== game);
  return (
    <>
      <header className={`wrap ${kickoff.head}`}>
        <div>
          <p className="when">{schedule.season} · Super Bowl</p>
          <h1>
            {isFinal
              ? `The ${schedule.teams[winner].nickname} are the champions`
              : "The Super Bowl has kicked off"}
          </h1>
        </div>
      </header>
      <FaceOff {...sidesOf(game, schedule)} size="big" />
      <div className="wrap">
        <p className={`glass ${days.about} ${days.ending}`}>
          <strong>
            {isFinal ? endingWords(game) : "Score to come with the next daily update"}
          </strong>{" "}
          <span>
            {longDate(date)}
            {stadium && `, ${stadium}`}
          </span>
        </p>
        <LatestResults schedule={{ ...schedule, games: others }} isPartOfPage />
      </div>
    </>
  );
}
