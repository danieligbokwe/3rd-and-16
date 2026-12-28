import { PageLink } from "@/components/PageLink";
import { TeamCode } from "@/components/TeamCode";
import { TeamLink } from "@/components/TeamLink";
import { season, teamByCode, throughWeek } from "@/lib/data";
import type { pageOf } from "@/lib/player-pages";
import { BOARDS, formatStat, PLAYER_STATS, type BoardKey } from "@/lib/player-stats";
import { resultWords } from "@/lib/player-words";
import type { Player, PlayerGame } from "@/lib/players";
import { count, listOf } from "@/lib/words";
import { isNothing } from "./numbers";
import page from "./page.module.css";
import { shownBoards } from "./parts";
import styles from "./Tables.module.css";

/** The columns for the main job, and fewer for something else a player does. */
const COLUMNS: Record<BoardKey, string[]> = {
  passing: ["completions", "yards", "touchdowns", "interceptions", "sacks_taken", "epa_per_play"],
  rushing: ["carries", "yards", "touchdowns", "epa_per_carry"],
  receiving: ["targets", "catches", "yards", "touchdowns", "epa_per_target"],
  defense: [
    "tackles",
    "sacks",
    "tackles_for_loss",
    "qb_hits",
    "passes_defended",
    "interceptions",
    "forced_fumbles",
  ],
};
const MORE_COLUMNS: Record<BoardKey, string[]> = {
  passing: ["yards", "touchdowns"],
  rushing: ["carries", "yards", "touchdowns"],
  receiving: ["catches", "yards", "touchdowns"],
  defense: ["tackles", "interceptions"],
};

/** One number from one game. A board is missing on a day with no throw, carry or target. */
function cell(game: PlayerGame, board: BoardKey, stat: string): string {
  const numbers = game[board];
  if (stat === "completions") {
    return numbers ? `${numbers.completions} of ${numbers.attempts}` : "0 of 0";
  }
  const value = numbers?.[stat] ?? null;
  if (value !== null) return formatStat(board, stat, value);
  return PLAYER_STATS[board][stat].format === "points" ? "–" : formatStat(board, stat, 0);
}

/** Every game of the season, the latest first. */
export function Games({ player }: { player: Player }) {
  const boards = shownBoards(player).map((board, i) => ({
    board,
    stats: (i === 0 ? COLUMNS : MORE_COLUMNS)[board],
  }));
  const noCount = player.weeks.some(({ snap_share }) => snap_share === null);
  return (
    <>
      <p className={page.note}>
        {season} regular season, through week {throughWeek}. Snaps are how much of the team’s
        offense or defense the player was on the field for.
        {noCount && " A dash there means the count is not in yet."}
      </p>
      <div className={`card ${styles.scroll}`} tabIndex={0} role="region" aria-label="Every game">
        <table className={styles.table}>
          <thead>
            {boards.length > 1 && (
              <tr>
                <td colSpan={3} />
                {boards.map(({ board, stats }) => (
                  <th key={board} scope="colgroup" colSpan={stats.length}>
                    {BOARDS.find(({ key }) => key === board)!.label}
                  </th>
                ))}
              </tr>
            )}
            <tr>
              <th scope="col">Week</th>
              <th scope="col" className={styles.left}>
                Opponent
              </th>
              <th scope="col" className={styles.left}>
                Result
              </th>
              {boards.map(({ board, stats }) =>
                stats.map((stat, i) => (
                  <th key={`${board} ${stat}`} scope="col" data-first={i === 0}>
                    {PLAYER_STATS[board][stat].label}
                  </th>
                )),
              )}
              <th scope="col">Snaps</th>
            </tr>
          </thead>
          <tbody>
            {[...player.weeks].reverse().map((game) => {
              const [outcome, score] = resultWords(game).split(" ");
              const opponent = teamByCode(game.opponent);
              return (
                <tr key={game.week}>
                  <th scope="row">
                    <PageLink href={`/games/?week=${game.week}`}>
                      <span className="sr-only">Week </span>
                      {game.week}
                    </PageLink>
                  </th>
                  <td className={styles.left}>
                    <span className={styles.opponent}>
                      <span>{game.home ? "vs" : "at"}</span>
                      <span className={styles.wide}>
                        <TeamLink team={opponent} />
                      </span>
                      <span className={styles.narrow}>
                        <TeamCode team={opponent} />
                      </span>
                    </span>
                  </td>
                  <td className={styles.left} data-lost={outcome === "Lost"}>
                    <abbr title={outcome}>{outcome[0]}</abbr> {score}
                  </td>
                  {boards.map(({ board, stats }) =>
                    stats.map((stat, i) => {
                      const text = cell(game, board, stat);
                      return (
                        <td
                          key={`${board} ${stat}`}
                          data-first={i === 0}
                          data-nothing={isNothing(text)}
                        >
                          {text}
                        </td>
                      );
                    }),
                  )}
                  <td>{game.snap_share === null ? "–" : `${game.snap_share}%`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** "2 penalties for 15 yards: false start and holding", with a count for a kind that repeats. */
export function Penalties({ penalties }: { penalties: ReturnType<typeof pageOf>["penalties"] }) {
  const { count: total, yards, types } = penalties;
  const kinds = types.map(({ type, count: times }) =>
    times > 1 ? `${type.toLowerCase()} (${times})` : type.toLowerCase(),
  );
  const howMany = total === 1 ? "1 penalty" : `${total} penalties`;
  return (
    <div className={styles.penalties}>
      <h3>Penalties</h3>
      <p>
        {total === 0
          ? "None this season."
          : `${howMany} for ${count(yards, "yard")}: ${listOf(kinds)}.`}
      </p>
      <p className={page.note}>
        The source names one player per play, so a second penalty on the same play can be missing.
      </p>
    </div>
  );
}
