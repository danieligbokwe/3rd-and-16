import type { TeamIdentity } from "@/lib/data";
import { formatStat, PLAYER_STATS, playerPath, statId, type BoardKey } from "@/lib/player-stats";
import { PageLink } from "./PageLink";
import styles from "./PlayerDetails.module.css";
import type { PlayerRow } from "./PlayerTable";
import { Rank } from "./Rank";
import { TeamLink } from "./TeamLink";

type Props = { board: BoardKey; stats: string[]; player: PlayerRow; team: TeamIdentity };

/** What opens under a player on a full list: every stat with its league rank, then where to go next. */
export function PlayerDetails({ board, stats, player, team }: Props) {
  return (
    <div className={styles.details}>
      <dl className={styles.stats}>
        {stats.map((key) => {
          const { value, rank } = player.stats[key];
          return (
            <div key={key}>
              <dt>
                <a href={`#${statId(board, key)}`}>{PLAYER_STATS[board][key].label}</a>
              </dt>
              <dd>
                {formatStat(board, key, value)}
                {rank !== null && <Rank rank={rank} colors={team.colors} />}
              </dd>
            </div>
          );
        })}
      </dl>
      <div className={styles.onward}>
        <PageLink href={playerPath(player.slug)}>Every {player.name} game</PageLink>
        <TeamLink team={team} />
      </div>
    </div>
  );
}
