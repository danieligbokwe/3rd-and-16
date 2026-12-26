import { PageLink } from "@/components/PageLink";
import { TeamLink, teamPath } from "@/components/TeamLink";
import type { ScheduledGame } from "@/lib/games";
import { Kickoff } from "./Kickoff";
import styles from "./page.module.css";
import { statusOf, weeksOf, type Schedule } from "./schedule";
import { kickoffTime, shortDate, weekName } from "./words";

/** One team's next game, big, then its whole season. */
export function TeamSchedule({ schedule, code }: { schedule: Schedule; code: string }) {
  const team = schedule.teams[code];
  const games = schedule.games.filter(({ away, home }) => away === code || home === code);
  const next = games.find((game) => statusOf(game, schedule.now) === "upcoming");
  return (
    <>
      {next ? (
        <Kickoff games={[next]} schedule={schedule} title={`Next for the ${team.nickname}`} />
      ) : (
        <section className="wrap opening">
          <p className="when">{schedule.season}</p>
          <h1>The {team.nickname} have no games left on the schedule</h1>
        </section>
      )}
      <section className={`wrap ${styles.season}`} aria-labelledby="season-title">
        <h2 id="season-title">Every {team.nickname} game</h2>
        <table>
          <caption>
            {schedule.season} season. {next && "Games under the blue line are still to come. "}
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
          <tbody>
            {weeksOf(schedule.games).map((anyGame) => {
              const game = games.find(({ week }) => week === anyGame.week);
              if (game) {
                return (
                  <Row
                    key={game.id}
                    game={game}
                    code={code}
                    schedule={schedule}
                    isNext={game === next}
                  />
                );
              }
              // A team left out of a playoff round is not having a week off
              return anyGame.round === "REG" ? (
                <tr key={anyGame.week}>
                  <td>{anyGame.week}</td>
                  <td colSpan={3}>Week off</td>
                </tr>
              ) : null;
            })}
          </tbody>
        </table>
      </section>
    </>
  );
}

type RowProps = { game: ScheduledGame; code: string; schedule: Schedule; isNext: boolean };

/** On a phone the stadium is left out, and the date sits under the week. */
function Row({ game, code, schedule, isNext }: RowProps) {
  const isHome = game.home === code;
  const [mine, theirs] = isHome
    ? [game.home_points!, game.away_points!]
    : [game.away_points!, game.home_points!];
  const status = statusOf(game, schedule.now);
  const outcome = mine > theirs ? "Won" : mine < theirs ? "Lost" : "Tied";
  return (
    <tr data-next={isNext} data-outcome={status === "final" ? outcome : undefined}>
      <td>
        {game.round === "REG" ? game.week : weekName(game, { short: true })}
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
