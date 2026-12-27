import { PageLink } from "@/components/PageLink";
import { PlayerLink } from "@/components/PlayerLink";
import { TeamCode } from "@/components/TeamCode";
import { teamPath } from "@/components/TeamLink";
import { teamByCode, throughWeek } from "@/lib/data";
import { BOARDS } from "@/lib/player-stats";
import { amount, gameLines, resultWords } from "@/lib/player-words";
import { weekBest, type GameList } from "@/lib/players";
import { Level } from "./Level";
import styles from "./page.module.css";

/** The best games anyone had in the latest week, three for each part of the game. */
export function BestGames() {
  return (
    <section className={styles.board} aria-labelledby="week-title">
      <div className={styles.boardTop}>
        <h2 id="week-title">The best games of week {throughWeek}</h2>
      </div>
      <div className={styles.week}>
        {weekBest.map((list) => (
          <BestAt key={list.board} list={list} />
        ))}
      </div>
    </section>
  );
}

function BestAt({ list }: { list: GameList }) {
  const { board, stat, games } = list;
  return (
    <div className="card">
      <h3>{BOARDS.find(({ key }) => key === board)!.label}</h3>
      <ol>
        {games.map(({ player, value }) => {
          const game = player.weeks.find(({ week }) => week === throughWeek)!;
          const { colors, ...team } = teamByCode(game.team);
          const opponent = teamByCode(game.opponent);
          const [number, unit] = amount(value, stat).split(" ");
          return (
            <li key={player.id}>
              <PlayerLink player={player} colors={colors} />
              <TeamCode team={team} />
              <p className={styles.best}>
                {number} <span>{unit}</span>
              </p>
              <p className={styles.line}>
                {gameLines(player, game, { board, stat })[0]}
                <br />
                {resultWords(game)} {game.home ? "against" : "at"} the{" "}
                <PageLink href={teamPath(opponent.slug)}>{opponent.nickname}</PageLink>
              </p>
            </li>
          );
        })}
      </ol>
      <Level list={list} value={amount(games.at(-1)!.value, stat)} />
    </div>
  );
}
