import { BigNumber } from "@/components/Jersey";
import { PageLink } from "@/components/PageLink";
import { PlayerLink } from "@/components/PlayerLink";
import { teamPath } from "@/components/TeamLink";
import { HelmetSlash } from "@/components/TeamTile";
import { striped, teamBlock } from "@/lib/colors";
import { teamByCode, type TeamIdentity } from "@/lib/data";
import { BOARDS, boardPath, formatStat, PLAYER_STATS, playerPath } from "@/lib/player-stats";
import { minimumWords, splitName } from "@/lib/player-words";
import { boardByKey, leadersOf, type LeaderList, type Minimum, type Player } from "@/lib/players";
import styles from "./page.module.css";

/** One part of the game: three lists of leaders, the main one first and biggest. */
export function Leaders({ board }: { board: (typeof BOARDS)[number] }) {
  const { key, label, people } = board;
  const { players, minimum } = boardByKey(key);
  return (
    <section className={styles.board} aria-labelledby={`${key}-title`}>
      <div className={styles.boardTop}>
        <h2 id={`${key}-title`}>{label}</h2>
        <PageLink href={boardPath(key)}>
          All {players.length} {people}
        </PageLink>
      </div>
      <div className={styles.lists}>
        {leadersOf(key).map((list) => (
          <TopFive key={list.stat} list={list} minimum={minimum} />
        ))}
      </div>
    </section>
  );
}

/** First place as a block of team color, then the next four with bars. */
function TopFive({ list, minimum }: { list: LeaderList; minimum: Minimum | null }) {
  const { board, stat, leaders } = list;
  const [first, ...others] = leaders;
  const { name, short, format } = PLAYER_STATS[board][stat];
  return (
    <div className={styles.list}>
      <h3>{name[0].toUpperCase() + name.slice(1)}</h3>
      <First player={first.player} value={formatStat(board, stat, first.value)} />
      <ol className={styles.others}>
        {others.map(({ player, value, rank }) => {
          const { colors, ...team } = teamByCode(player.team);
          return (
            <li key={player.id}>
              <span className={styles.place}>{rank}</span>
              <PlayerLink player={player} colors={colors} />
              <TeamCode team={team} />
              <span className={styles.value}>{formatStat(board, stat, value)}</span>
              <span className={styles.bar} aria-hidden="true">
                <span
                  style={{
                    width: `${Math.max(0, (value / first.value) * 100)}%`,
                    background: striped(colors),
                  }}
                />
              </span>
            </li>
          );
        })}
      </ol>
      {format === "points" && (
        <p className={styles.note}>
          {short}
          {minimum && ` At least ${minimumWords(board, minimum)}.`}
        </p>
      )}
    </div>
  );
}

function First({ player, value }: { player: Player; value: string }) {
  const team = teamByCode(player.team);
  const { first, last } = splitName(player.name);
  return (
    <div className={styles.first} style={teamBlock(team.colors)}>
      <HelmetSlash colors={team.colors} />
      <BigNumber number={player.number} position={player.position} colors={team.colors} />
      <PageLink className={styles.firstName} href={playerPath(player.slug)}>
        <span>{first}</span> {last}
      </PageLink>
      <PageLink className={styles.firstTeam} href={teamPath(team.slug)}>
        {team.nickname}
      </PageLink>
      <p>{value}</p>
    </div>
  );
}

/** "CIN", linked to the team's page and read out as the full name. */
export function TeamCode({ team }: { team: Pick<TeamIdentity, "team" | "slug" | "name"> }) {
  return (
    <PageLink className={styles.code} href={teamPath(team.slug)}>
      <span aria-hidden="true">{team.team}</span>
      <span className="sr-only">{team.name}</span>
    </PageLink>
  );
}
