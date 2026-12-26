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
            {schedule.season} season. The blue line is where it stands now.{" "}
            <PageLink href={teamPath(team.slug)}>All {team.nickname} stats</PageLink>
          </caption>
          <thead>
            <tr>
              <th scope="col">Week</th>
              <th scope="col">Opponent</th>
              <th scope="col">Result</th>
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
                  <td colSpan={2}>Week off</td>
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

function Row({ game, code, schedule, isNext }: RowProps) {
  const { round, week, date, kickoff, neutral, overtime } = game;
  const isHome = game.home === code;
  const [mine, theirs] = isHome
    ? [game.home_points, game.away_points]
    : [game.away_points, game.home_points];
  const status = statusOf(game, schedule.now);
  return (
    <tr data-next={isNext}>
      <td>
        {round === "REG" ? week : weekName(game)}
        <span>{shortDate(date)}</span>
      </td>
      <th scope="row">
        <span>{neutral || isHome ? "vs" : "at"}</span>
        <TeamLink team={schedule.teams[isHome ? game.away : game.home]} />
      </th>
      <td>
        {status === "upcoming" && kickoffTime(kickoff)}
        {status === "kicked off" && "Score to come"}
        {status === "final" && (
          <>
            {mine! > theirs! ? "Won" : mine! < theirs! ? "Lost" : "Tied"} {mine}–{theirs}
            {overtime && " in overtime"}
          </>
        )}
      </td>
    </tr>
  );
}
