import { TeamLink } from "@/components/TeamLink";
import { season, teamByCode, throughWeek, type Game, type Team } from "@/lib/data";
import styles from "./page.module.css";

const RESULTS = { W: "Won", L: "Lost", T: "Tied" };

/** Every result so far, then any final games whose week is still going on. */
export function Results({ team: { games, uncounted_games: uncounted } }: { team: Team }) {
  return (
    <table className={styles.results}>
      <caption>
        {season} regular season, through week {throughWeek}. Weeks off are left out.
      </caption>
      <thead>
        <tr>
          <th scope="col">Week</th>
          <th scope="col">Opponent</th>
          <th scope="col">Result</th>
        </tr>
      </thead>
      <tbody>
        {games.map((game) => (
          <Result key={game.week} game={game} />
        ))}
      </tbody>
      {uncounted.length > 0 && (
        <tbody className={styles.uncounted}>
          <tr>
            <th scope="rowgroup" colSpan={3}>
              <strong>Not counted yet.</strong> A game counts in the record and stats once every
              game that week is final.
            </th>
          </tr>
          {uncounted.map((game) => (
            <Result key={game.week} game={game} />
          ))}
        </tbody>
      )}
    </table>
  );
}

function Result({ game }: { game: Game }) {
  return (
    <tr data-result={game.result}>
      <td>{game.week}</td>
      <th scope="row">
        <span className={styles.where}>{game.home ? "vs" : "at"}</span>
        <TeamLink team={teamByCode(game.opponent)} />
      </th>
      <td>
        <span className={styles.outcome}>{RESULTS[game.result]}</span> {game.points}–
        {game.opponent_points}
      </td>
    </tr>
  );
}
