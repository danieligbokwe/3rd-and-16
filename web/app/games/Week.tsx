import { TeamLink } from "@/components/TeamLink";
import { Days } from "./Days";
import styles from "./page.module.css";
import { weeksOf, type Schedule } from "./schedule";
import { ViewLink } from "./ViewPicker";
import { weekName } from "./words";

/** Every game of one week, played or still to come. */
export function Week({ schedule, week }: { schedule: Schedule; week: number }) {
  const games = schedule.games.filter((game) => game.week === week);
  const playing = new Set(games.flatMap(({ away, home }) => [away, home]));
  const off = Object.values(schedule.teams).filter(({ team }) => !playing.has(team));
  return (
    <div className="wrap">
      <section className="opening">
        <p className="when">{schedule.season}</p>
        <h1>{weekName(games[0])}</h1>
        <WeekLinks schedule={schedule} week={week} />
      </section>
      <Days games={games} schedule={schedule} />
      {games[0].round === "REG" && off.length > 0 && (
        <section className={styles.day}>
          <h2>Week off</h2>
          <ul className={styles.off}>
            {off.map((team) => (
              <li key={team.team}>
                <TeamLink team={team} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <WeekLinks schedule={schedule} week={week} />
    </div>
  );
}

/** The weeks on either side. */
function WeekLinks({ schedule, week }: { schedule: Schedule; week: number }) {
  const weeks = weeksOf(schedule.games);
  const here = weeks.findIndex((game) => game.week === week);
  const [before, after] = [weeks[here - 1], weeks[here + 1]];
  return (
    <p className={styles.weekLinks}>
      {before && <ViewLink to={{ name: "week", week: before.week }}>{weekName(before)}</ViewLink>}
      {after && <ViewLink to={{ name: "week", week: after.week }}>{weekName(after)}</ViewLink>}
    </p>
  );
}
