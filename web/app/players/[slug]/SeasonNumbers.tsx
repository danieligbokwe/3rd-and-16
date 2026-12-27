import { Rank } from "@/components/Rank";
import type { TeamColor } from "@/lib/colors";
import { throughWeek } from "@/lib/data";
import { BRIEF } from "@/lib/player-page-words";
import { BOARDS, hasNone, PLAYER_STATS, wholeNumber, type BoardKey } from "@/lib/player-stats";
import { players, type Player } from "@/lib/players";
import { bigNumber, isCounted, numberFrom } from "./numbers";
import styles from "./SeasonNumbers.module.css";
import { weeksOf } from "./weeks";

type Props = { player: Player; board: BoardKey; colors: TeamColor[] };

/** "Passing yards", but "Yards per throw", which cannot be mixed up with another board. */
function titleOf(board: BoardKey, stat: string): string {
  const { label, name } = PLAYER_STATS[board][stat];
  return ["Yards", "Touchdowns"].includes(label) ? name[0].toUpperCase() + name.slice(1) : label;
}

/** A league rank, or null when the player has none of the thing that is ranked. */
function rankIn({ player, board }: Props, stat: string): number | null {
  const { value, rank } = player.boards[board]!.stats[stat];
  return hasNone(board, stat, value) ? null : rank;
}

/** "No catches yet", when that is why an average is blank. */
function whyBlank({ player, board }: Props, stat: string): string | undefined {
  const { stats } = player.boards[board]!;
  if (stats[stat].value !== null) return;
  // What the average is about: throws, carries, targets or catches
  const plays =
    stat === "yards_per_catch"
      ? "catches"
      : Object.keys(stats).find((one) => PLAYER_STATS[board][one].isWorkload)!;
  if (!stats[plays].value) return `No ${PLAYER_STATS[board][plays].label.toLowerCase()} yet`;
}

/** A few words of meaning, or that the player shares first place. */
function briefOf(props: Props, stat: string): string {
  const { player, board } = props;
  const { stats } = player.boards[board]!;
  const reason = whyBlank(props, stat);
  if (reason) return reason;
  const isShared =
    stats[stat].rank === 1 &&
    players.some((other) => other !== player && other.boards[board]?.stats[stat].rank === 1);
  if (isShared) {
    const most = isCounted(board, stat) ? "most" : "best";
    return `Tied for ${PLAYER_STATS[board][stat].fewestIsBest ? "fewest" : most} in the league`;
  }
  return stat === "completion_rate"
    ? `${wholeNumber(stats.completions.value!)} of ${wholeNumber(stats.attempts.value!)} throws were caught`
    : BRIEF[board][stat];
}

/** One small bar for each game. The best stands out, or none where the fewest is best. */
function GameBars({ values, best }: { values: (number | null)[]; best?: number }) {
  const known = values.filter((value) => value !== null);
  const low = Math.min(0, ...known);
  const range = Math.max(0, ...known) - low;
  return (
    <span className={styles.bars} aria-hidden="true">
      {values.map((value, i) => (
        <span
          key={i}
          data-best={value === best}
          style={{ height: value === null ? 0 : `${Math.max(6, ((value - low) / range) * 100)}%` }}
        />
      ))}
    </span>
  );
}

/** The numbers of the player's main job on eight cards, best league rank first. */
export function MainNumbers(props: Props) {
  const { player, board, colors } = props;
  const { stats } = player.boards[board]!;
  // Being used a lot is not something to rank well in, so it goes last
  const place = (stat: string) =>
    PLAYER_STATS[board][stat].isWorkload ? Infinity : (rankIn(props, stat) ?? Infinity);
  const keys = Object.keys(BRIEF[board]).sort((a, b) => place(a) - place(b) || 0);

  return (
    <dl className={styles.cards}>
      {keys.map((stat) => {
        const rank = rankIn(props, stat);
        const values = player.weeks.map((game) => numberFrom(game, board, stat));
        return (
          <div key={stat} className={styles.card}>
            <dt>{titleOf(board, stat)}</dt>
            <dd>
              {rank && <Rank rank={rank} colors={colors} />}
              <strong>{bigNumber(board, stat, stats[stat].value)}</strong>
              <span className={styles.brief}>{briefOf(props, stat)}</span>
              {/* Not every number is known game by game */}
              {values.some(Boolean) && (
                <GameBars
                  values={values}
                  best={
                    PLAYER_STATS[board][stat].fewestIsBest
                      ? undefined
                      : Math.max(...values.filter((value) => value !== null))
                  }
                />
              )}
            </dd>
          </div>
        );
      })}
      {/* Fills the last place where a board has seven numbers */}
      {keys.length % 2 === 1 && (
        <div className={styles.card}>
          <dt>Games</dt>
          <dd>
            <strong>{player.games}</strong>
            <span className={styles.brief}>In the {throughWeek} weeks so far</span>
            <GameBars values={weeksOf(player).map(({ game }) => (game ? 1 : 0))} />
          </dd>
        </div>
      )}
    </dl>
  );
}

/** The numbers of something else the player does regularly, smaller and on one card. */
export function OtherNumbers(props: Props) {
  const { player, board, colors } = props;
  return (
    <section className={`card ${styles.other}`}>
      <h3>{BOARDS.find(({ key }) => key === board)!.label}</h3>
      <dl>
        {Object.entries(player.boards[board]!.stats).map(([stat, { value }]) => {
          const rank = rankIn(props, stat);
          return (
            <div key={stat}>
              <dt>{PLAYER_STATS[board][stat].label}</dt>
              <dd>
                {bigNumber(board, stat, value)}
                {rank && <Rank rank={rank} colors={colors} />}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
