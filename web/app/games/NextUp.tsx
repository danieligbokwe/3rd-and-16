import { useState } from "react";
import type { ScheduledGame } from "@/lib/games";
import { Days } from "./Days";
import days from "./Days.module.css";
import { Kickoff } from "./Kickoff";
import kickoff from "./Kickoff.module.css";
import { KickedOff } from "./KickedOff";
import { LatestResults } from "./LatestResults";
import { nextKickoff, statusOf, weeksOf, type Schedule } from "./schedule";
import { SuperBowl } from "./SuperBowl";
import { nextWords, roundAfter, weekWords } from "./words";

/** The next kickoff first and biggest, then everything after it in order. */
export function NextUp({ schedule }: { schedule: Schedule }) {
  const { games, now } = schedule;
  const upcoming = games.filter((game) => statusOf(game, now) === "upcoming");
  const kickedOff = games.filter((game) => statusOf(game, now) === "kicked off");
  // This week and the next, then one more week for each press of the button
  const [weeksAhead, setWeeksAhead] = useState(1);

  if (upcoming.length === 0) return <NothingNext schedule={schedule} kickedOff={kickedOff} />;

  const next = nextKickoff(upcoming);
  const lastWeek = next[0].week + weeksAhead;
  const shown = upcoming.filter((game) => game.week <= lastWeek && !next.includes(game));
  const following = weeksOf(upcoming).find(({ week }) => week > lastWeek);
  const round = roundAfter(games[games.length - 1]);
  return (
    <>
      <Kickoff games={next} schedule={schedule} title={nextWords(next)} />
      <div className="wrap">
        <KickedOff games={kickedOff} schedule={schedule} />
        <Days games={shown} schedule={schedule} week={next[0].week} />
        {following ? (
          <button type="button" className={`wide-button ${days.more}`} onClick={() => setWeeksAhead(weeksAhead + 1)}>
            Show {weekWords(following)}
          </button>
        ) : (
          round && (
            <p className={days.later}>Still to come: the {round}, once the teams are set.</p>
          )
        )}
      </div>
    </>
  );
}

type NothingNextProps = { schedule: Schedule; kickedOff: ScheduledGame[] };

/** Every game on the schedule has kicked off. The next round joins it once its teams are set. */
function NothingNext({ schedule, kickedOff }: NothingNextProps) {
  const last = schedule.games[schedule.games.length - 1];
  const round = roundAfter(last);
  if (!round) return <SuperBowl game={last} schedule={schedule} />;
  return (
    <>
      <header className={`wrap ${kickoff.head}`}>
        <div>
          <p className="when">{schedule.season} · Playoffs</p>
          <h1>
            <small>Next up </small>
            The {round}
          </h1>
        </div>
        <p className={kickoff.countdown}>Teams not set yet</p>
      </header>
      <div className="wrap">
        <KickedOff games={kickedOff} schedule={schedule} />
        <LatestResults schedule={schedule} isPartOfPage />
      </div>
    </>
  );
}
