import type { CSSProperties } from "react";
import { BigNumber, jerseyBlock } from "@/components/Jersey";
import { PageLink } from "@/components/PageLink";
import { PlayerFace } from "@/components/PlayerFace";
import { PlayerLink } from "@/components/PlayerLink";
import { TeamCode } from "@/components/TeamCode";
import { teamPath } from "@/components/TeamLink";
import { HelmetSlash } from "@/components/TeamTile";
import { striped } from "@/lib/colors";
import { teamByCode } from "@/lib/data";
import {
  BOARDS,
  boardPath,
  formatStat,
  PLAYER_STATS,
  playerPath,
  splitName,
} from "@/lib/player-stats";
import { minimumWords } from "@/lib/player-words";
import { boardByKey, leadersOf, type LeaderList, type Player } from "@/lib/players";
import styles from "./page.module.css";

/** One part of the game: three lists of leaders, the main one first. */
export function Leaders({ board }: { board: (typeof BOARDS)[number] }) {
  const { key, label, people } = board;
  const { players, minimum } = boardByKey(key);
  const lists = leadersOf(key);
  return (
    <section className={styles.board} aria-labelledby={`${key}-title`}>
      <div className={styles.boardTop}>
        <h2 id={`${key}-title`}>{label}</h2>
        <PageLink href={boardPath(key)}>
          All {players.length} {people}
        </PageLink>
      </div>
      <div className={styles.lists}>
        {lists.map((list) => (
          <TopFive key={list.stat} list={list} />
        ))}
      </div>
      {lists
        .map(({ stat }) => PLAYER_STATS[key][stat])
        .filter(({ format }) => format === "points")
        .map(({ name, short }) => (
          <p key={name} className={styles.note}>
            <strong>{sentenceCase(name)}.</strong> {short}
            {minimum && ` At least ${minimumWords(key, minimum)}.`}
          </p>
        ))}
    </section>
  );
}

const sentenceCase = (words: string) => words[0].toUpperCase() + words.slice(1);

/** First place with a photo on the team's color, then the next four with bars. */
function TopFive({ list }: { list: LeaderList }) {
  const { board, stat, leaders } = list;
  const [first, ...others] = leaders;
  return (
    <div className={`card ${styles.list}`}>
      <h3>{sentenceCase(PLAYER_STATS[board][stat].name)}</h3>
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
    </div>
  );
}

/** Two halves, as at the top of a player's page: the whole photo, then the words on the team's color. */
function First({ player, value }: { player: Player; value: string }) {
  const team = teamByCode(player.team);
  const { first, last } = splitName(player.name);
  return (
    <div className={`lit ${styles.first}`} style={jerseyBlock(team.colors)}>
      <span className={player.face ? styles.photoHalf : styles.numberHalf}>
        {player.face ? (
          <PlayerFace player={player} colors={team.colors} />
        ) : (
          <BigNumber number={player.number} position={player.position} colors={team.colors} />
        )}
        <HelmetSlash colors={team.colors} />
      </span>
      <PageLink
        className={styles.firstName}
        href={playerPath(player.slug)}
        style={{ "--letters": last.length } as CSSProperties}
      >
        <span>{first}</span> {last}
      </PageLink>
      <PageLink className={styles.firstTeam} href={teamPath(team.slug)}>
        {team.nickname}
      </PageLink>
      <p>{value}</p>
    </div>
  );
}
