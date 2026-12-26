import { jerseyBlock } from "@/components/Jersey";
import { Rank } from "@/components/Rank";
import { HelmetSlash } from "@/components/TeamTile";
import type { TeamColor } from "@/lib/colors";
import { throughWeek } from "@/lib/data";
import { BRIEF } from "@/lib/player-page-words";
import {
  BOARDS,
  formatStat,
  hasNone,
  PLAYER_STATS,
  wholeNumber,
  type BoardKey,
} from "@/lib/player-stats";
import type { Player } from "@/lib/players";
import styles from "./SeasonNumbers.module.css";

type Props = { player: Player; board: BoardKey; colors: TeamColor[] };

/** A whole number of sacks needs no decimal outside a column. */
export const bigNumber = (board: BoardKey, stat: string, value: number | null) =>
  PLAYER_STATS[board][stat].format === "half" && value !== null
    ? String(value)
    : formatStat(board, stat, value);

/** A league rank, unless the player has none of the thing that is ranked. */
function rankOf({ player, board, colors }: Props, stat: string) {
  const { value, rank } = player.boards[board]!.stats[stat];
  return rank === null || hasNone(board, stat, value) ? null : <Rank rank={rank} colors={colors} />;
}

/** The numbers of the player's main job, as eight tiles. The first is in the team's colors. */
export function MainNumbers(props: Props) {
  const { player, board, colors } = props;
  const { stats } = player.boards[board]!;
  // Throws and completions are in the words under the completion rate instead
  const keys = Object.keys(stats).filter((stat) => BRIEF[board][stat]);
  // Defenders have such different jobs that each opens with what they rank best in
  if (board === "defense") {
    const place = (stat: string) =>
      hasNone(board, stat, stats[stat].value) ? Infinity : (stats[stat].rank ?? Infinity);
    keys.sort((a, b) => place(a) - place(b) || 0);
  }
  const { attempts, completions } = stats;

  return (
    <dl className={styles.tiles}>
      {keys.map((stat, i) => (
        <div key={stat} style={i === 0 ? jerseyBlock(colors) : undefined}>
          {i === 0 && <HelmetSlash colors={colors} />}
          <dt>{PLAYER_STATS[board][stat].label}</dt>
          <dd>
            <strong>{bigNumber(board, stat, stats[stat].value)}</strong>
            {rankOf(props, stat)}
            <span className={styles.brief}>
              {stat === "completion_rate"
                ? `${wholeNumber(completions.value!)} of ${wholeNumber(attempts.value!)} throws were caught`
                : BRIEF[board][stat]}
            </span>
          </dd>
        </div>
      ))}
      {/* Fills the last place where a board has seven numbers */}
      {keys.length % 2 === 1 && (
        <div>
          <dt>Games</dt>
          <dd>
            <strong>{player.games}</strong>
            <span className={styles.brief}>In the {throughWeek} weeks so far</span>
          </dd>
        </div>
      )}
    </dl>
  );
}

/** The numbers of something else the player does regularly, smaller and in one row. */
export function OtherNumbers(props: Props) {
  const { player, board } = props;
  const { stats } = player.boards[board]!;
  return (
    <section className={styles.other}>
      <h3>{BOARDS.find(({ key }) => key === board)!.label}</h3>
      <dl>
        {Object.entries(stats).map(([stat, { value }]) => (
          <div key={stat}>
            <dt>{PLAYER_STATS[board][stat].label}</dt>
            <dd>
              {bigNumber(board, stat, value)}
              {rankOf(props, stat)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
