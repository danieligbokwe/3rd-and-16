import { useState } from "react";
import { FaceOff } from "@/components/FaceOff";
import type { ScheduledGame } from "@/lib/games";
import { Days } from "./Days";
import { Kickoff } from "./Kickoff";
import { KickedOff } from "./KickedOff";
import { LatestResults } from "./LatestResults";
import styles from "./page.module.css";
import { nextKickoff, sidesOf, statusOf, weeksOf, type Schedule } from "./schedule";
import { weekName } from "./words";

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
  return (
    <>
      <Kickoff
        games={next}
        schedule={schedule}
        title={next.length === 1 ? "Next kickoff" : `Next kickoff, ${next.length} games at once`}
      />
      <div className="wrap">
        <KickedOff games={kickedOff} schedule={schedule} />
        <Days games={shown} schedule={schedule} week={next[0].week} />
        {following && (
          <button type="button" className={styles.more} onClick={() => setWeeksAhead(weeksAhead + 1)}>
            Show {weekName(following).toLowerCase()}
          </button>
        )}
      </div>
    </>
  );
}

type NothingNextProps = { schedule: Schedule; kickedOff: ScheduledGame[] };

/** Between rounds, or once the season is over: say so, then show the latest results. */
function NothingNext({ schedule, kickedOff }: NothingNextProps) {
  const last = schedule.games[schedule.games.length - 1];
  const isWaiting = kickedOff.includes(last);
  if (last.round === "SB" && !isWaiting) return <Champions game={last} schedule={schedule} />;

  const over = {
    REG: "The regular season is over",
    WC: "The wild card games are over",
    DIV: "The divisional round is over",
    CON: "The conference championships are over",
    SB: "The Super Bowl has kicked off",
  }[last.round];
  return (
    <div className="wrap">
      <section className="opening">
        <p className="when">
          {schedule.season} · {weekName(last)}
        </p>
        <h1>{over}</h1>
        <p className="lede">
          {last.round === "SB"
            ? "It is the last game of the season. The score will be here after the next daily update."
            : "The next games will be here as soon as they are on the schedule."}
        </p>
      </section>
      <KickedOff games={kickedOff} schedule={schedule} />
      <LatestResults schedule={schedule} isPartOfPage />
    </div>
  );
}

function Champions({ game, schedule }: { game: ScheduledGame; schedule: Schedule }) {
  const winner = game.away_points! > game.home_points! ? game.away : game.home;
  return (
    <>
      <header className={`wrap ${styles.kickoffHead}`}>
        <div>
          <p className="when">{schedule.season} · Super Bowl</p>
          <h1>The {schedule.teams[winner].nickname} are the champions</h1>
        </div>
      </header>
      <FaceOff {...sidesOf(game, schedule)} size="big" />
      <div className="wrap">
        <LatestResults schedule={schedule} isPartOfPage />
      </div>
    </>
  );
}
