import { PageLink } from "@/components/PageLink";
import { TeamLink, teamPath } from "@/components/TeamLink";
import { HelmetSlash } from "@/components/TeamTile";
import { teamBlock } from "@/lib/colors";
import type { ScheduledGame } from "@/lib/games";
import { Kickoff } from "./Kickoff";
import styles from "./TeamSchedule.module.css";
import { statusOf, weeksOf, type Schedule } from "./schedule";
import { kickoffTime, shortDate, shortWeekName } from "./words";

/** One team's next game, big, then its whole season. */
export function TeamSchedule({ schedule, code }: { schedule: Schedule; code: string }) {
  const { season, games, teams, now } = schedule;
  const team = teams[code];
  const own = games.filter(({ away, home }) => away === code || home === code);
  const next = own.find((game) => statusOf(game, now) === "upcoming");
  const weeks = weeksOf(games).map((lastGame) => ({
    lastGame,
    game: own.find(({ week }) => week === lastGame.week),
  }));
  // A week off is over once the last game of that week has kicked off
  const isAhead = ({ lastGame, game = lastGame }: SeasonWeek) => statusOf(game, now) === "upcoming";
  const rows = (some: SeasonWeek[]) =>
    some.map((week) => <Row key={week.lastGame.week} {...week} code={code} schedule={schedule} />);
  return (
    <>
      {next ? (
        <Kickoff games={[next]} schedule={schedule} title={`Next for the ${team.nickname}`} />
      ) : (
        <section className="wrap opening">
          <p className="when">{season}</p>
          <h1>The {team.nickname} have no game ahead on the schedule</h1>
        </section>
      )}
      <section className={`wrap ${styles.season}`} aria-labelledby="season-title">
        <h2 id="season-title">Every {team.nickname} game</h2>
        <div className="card">
          <table>
            <caption>
              {season} season.{" "}
              <PageLink href={teamPath(team.slug)}>All {team.nickname} stats</PageLink>
            </caption>
            <thead>
              <tr>
                <th scope="col">Week</th>
                <th scope="col">Opponent</th>
                <th scope="col">Result</th>
                <th scope="col">Stadium</th>
              </tr>
            </thead>
            <tbody>{rows(weeks.filter((week) => !isAhead(week)))}</tbody>
            {next && (
              <tbody>
                <tr className={styles.ahead}>
                  <th className="lit" scope="rowgroup" colSpan={4} style={teamBlock(team.colors)}>
                    <HelmetSlash colors={team.colors} />
                    Still to come
                  </th>
                </tr>
                {rows(weeks.filter(isAhead))}
              </tbody>
            )}
          </table>
        </div>
      </section>
    </>
  );
}

type SeasonWeek = {
  /** The last game anyone plays that week. */
  lastGame: ScheduledGame;
  /** The team's own, unless it is off that week. */
  game?: ScheduledGame;
};

type RowProps = SeasonWeek & { code: string; schedule: Schedule };

/** On a phone the stadium is left out, and the date sits under the week. */
function Row({ lastGame, game, code, schedule }: RowProps) {
  if (!game) {
    // A team that is out of the playoffs is not having a week off
    if (lastGame.round !== "REG") return null;
    return (
      <tr>
        <td>{lastGame.week}</td>
        <td colSpan={3}>Week off</td>
      </tr>
    );
  }
  const isHome = game.home === code;
  const [mine, theirs] = isHome
    ? [game.home_points!, game.away_points!]
    : [game.away_points!, game.home_points!];
  const status = statusOf(game, schedule.now);
  const outcome = mine > theirs ? "Won" : mine < theirs ? "Lost" : "Tied";
  return (
    <tr data-outcome={status === "final" ? outcome : undefined}>
      <td>
        {game.round === "REG" ? game.week : shortWeekName(game)}
        <small>{shortDate(game.date)}</small>
      </td>
      <th scope="row">
        <div>
          <span>{game.neutral || isHome ? "vs" : "at"}</span>
          <TeamLink team={schedule.teams[isHome ? game.away : game.home]} />
        </div>
      </th>
      <td>
        {status === "upcoming" && kickoffTime(game.kickoff)}
        {status === "kicked off" && "Score to come"}
        {status === "final" && (
          <>
            <span>{outcome}</span> {mine}–{theirs}
            {game.overtime && <small>in overtime</small>}
          </>
        )}
      </td>
      <td>{game.stadium}</td>
    </tr>
  );
}
